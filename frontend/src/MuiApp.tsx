import { useState, useEffect, useMemo } from 'react';
import {
  Typography,
  Container,
  Box,
  CircularProgress,
  Paper,
} from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { mockAnalysisData } from './data/mockData';
import { theme } from './utils/theme';
import { formatDate } from './utils/dateUtils';
import {
  Header,
  TeamPicker,
  UserSection,
  ProjectFilterBar,
} from './components';
import {
  AnalysisReport,
  Branch,
  Commit,
  Contributor,
  Issue,
  PullRequest,
} from './types';
import classConfigJson from '../../classConfig.json';

// TypeScript interfaces for classConfig
interface TeamEntry {
  repo: string;
  teamName: string;
}

interface ClassMember {
  login: string;
  name: string;
  andrewId: string;
}

interface SubProject {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
}

interface SimpleProject {
  id: string;
  label: string;
  startDate: string;
  endDate: string;
}

interface ProjectWithSubParts {
  id: string;
  label: string;
  subProjects: SubProject[];
}

type Project = SimpleProject | ProjectWithSubParts;

interface ClassConfig {
  org: string;
  repoFilter: string;
  members: ClassMember[];
  projects: Project[];
}

const config = classConfigJson as ClassConfig;

function getProjectDateBounds(projects: Project[]): {
  startDate: string;
  endDate: string;
} | null {
  const dateRanges: Array<{ startDate: string; endDate: string }> = [];

  for (const project of projects) {
    if (hasSubProjects(project)) {
      for (const subProject of project.subProjects) {
        dateRanges.push({
          startDate: subProject.startDate,
          endDate: subProject.endDate,
        });
      }
    } else {
      dateRanges.push({
        startDate: project.startDate,
        endDate: project.endDate,
      });
    }
  }

  if (dateRanges.length === 0) {
    return null;
  }

  const sortedByStart = [...dateRanges].sort((a, b) =>
    a.startDate.localeCompare(b.startDate)
  );
  const sortedByEnd = [...dateRanges].sort((a, b) =>
    a.endDate.localeCompare(b.endDate)
  );

  return {
    startDate: sortedByStart[0].startDate,
    endDate: sortedByEnd[sortedByEnd.length - 1].endDate,
  };
}

function hasSubProjects(project: Project): project is ProjectWithSubParts {
  return 'subProjects' in project;
}

function isInWindow(dateString: string, fromDate: Date, toDate: Date): boolean {
  const date = new Date(dateString);
  const time = date.getTime();

  if (Number.isNaN(time)) {
    return false;
  }

  return time >= fromDate.getTime() && time <= toDate.getTime();
}

function buildFilteredContributors(
  sourceContributors: Contributor[],
  pullRequests: PullRequest[],
  issues: Issue[],
  commits: Commit[],
  branches: Branch[]
): Contributor[] {
  const avatarByLogin = new Map(
    sourceContributors.map((contributor) => [
      contributor.login,
      contributor.avatar_url,
    ])
  );

  const contributors = new Set<string>();
  for (const commit of commits) {
    contributors.add(commit.committer);
  }
  for (const pullRequest of pullRequests) {
    contributors.add(pullRequest.author);
    for (const reviewer of pullRequest.reviewers) {
      contributors.add(reviewer);
    }
  }
  for (const issue of issues) {
    contributors.add(issue.author);
    for (const assignee of issue.assignees) {
      contributors.add(assignee);
    }
  }
  for (const branch of branches) {
    for (const branchContributor of branch.contributors) {
      contributors.add(branchContributor);
    }
  }

  return [...contributors]
    .sort((a, b) => a.localeCompare(b))
    .map((login) => {
      const commitsCount = commits.filter(
        (commit) => commit.committer === login
      ).length;
      const pullRequestCount = pullRequests.filter(
        (pullRequest) => pullRequest.author === login
      ).length;

      return {
        login,
        commits: commitsCount,
        commits_all_branches: commitsCount,
        prs: pullRequestCount,
        avatar_url: avatarByLogin.get(login),
      };
    });
}

function filterAnalysisByWindow(
  analysis: AnalysisReport,
  startDate: string,
  endDate: string
): AnalysisReport {
  const from = new Date(startDate);
  from.setHours(0, 0, 0, 0);
  const to = new Date(endDate);
  to.setHours(23, 59, 59, 999);

  const filteredPullRequests = analysis.pull_requests.filter((pullRequest) =>
    isInWindow(pullRequest.created_at, from, to)
  );
  const filteredIssues = analysis.issues.filter((issue) =>
    isInWindow(issue.created_at, from, to)
  );
  const filteredCommits = (analysis.commits || []).filter((commit) =>
    isInWindow(commit.date, from, to)
  );
  const filteredBranches = (analysis.branches || []).filter((branch) =>
    isInWindow(branch.last_commit_date, from, to)
  );

  const filteredContributors = buildFilteredContributors(
    analysis.contributors,
    filteredPullRequests,
    filteredIssues,
    filteredCommits,
    filteredBranches
  );

  const reviewedPullRequests = filteredPullRequests.filter(
    (pullRequest) => pullRequest.reviewers.length > 0
  ).length;
  const reviewCoverage =
    filteredPullRequests.length > 0
      ? reviewedPullRequests / filteredPullRequests.length
      : 0;

  return {
    ...analysis,
    window: {
      from: from.toISOString(),
      to: to.toISOString(),
    },
    summary: {
      contributors_active: filteredContributors.length,
      prs_opened: filteredPullRequests.length,
      issues_opened: filteredIssues.filter((issue) => !issue.is_closed).length,
      issues_closed: filteredIssues.filter((issue) => issue.is_closed).length,
      pct_prs_reviewed: reviewCoverage,
    },
    contributors: filteredContributors,
    pull_requests: filteredPullRequests,
    commits: filteredCommits,
    issues: filteredIssues,
    branches: filteredBranches,
  };
}

function App() {
  const [analysisData, setAnalysisData] =
    useState<AnalysisReport>(mockAnalysisData);
  const [owner, setOwner] = useState('');
  const [repo, setRepo] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );

  const projectDateBounds = getProjectDateBounds(config.projects);

  const [teams, setTeams] = useState<TeamEntry[]>([]);
  const [isLoadingTeams, setIsLoadingTeams] = useState(false);
  const [teamsError, setTeamsError] = useState<string | null>(null);

  useEffect(() => {
    setIsLoadingTeams(true);
    setTeamsError(null);
    fetch(
      `http://localhost:8000/repos?org=${encodeURIComponent(config.org)}&filter=${encodeURIComponent(config.repoFilter)}`
    )
      .then((res) => {
        if (!res.ok) {
          throw new Error(`Failed to load teams: ${res.statusText}`);
        }
        return res.json() as Promise<TeamEntry[]>;
      })
      .then((data) => setTeams(data))
      .catch((err: unknown) =>
        setTeamsError(
          err instanceof Error ? err.message : 'Failed to load teams'
        )
      )
      .finally(() => setIsLoadingTeams(false));
  }, []);

  // Initialize dates: default to last 14 days
  const getDefaultStartDate = () => {
    const date = new Date();
    date.setDate(date.getDate() - 14);
    return date.toISOString().split('T')[0];
  };

  const getDefaultEndDate = () => {
    return new Date().toISOString().split('T')[0];
  };

  const [startDate, setStartDate] = useState(
    projectDateBounds?.startDate ?? getDefaultStartDate()
  );
  const [endDate, setEndDate] = useState(
    projectDateBounds?.endDate ?? getDefaultEndDate()
  );

  const data = useMemo(
    () => filterAnalysisByWindow(analysisData, startDate, endDate),
    [analysisData, startDate, endDate]
  );

  // Accept optional overrides to avoid stale state when called right after setState
  const fetchAnalysisData = async (
    ownerOverride?: string,
    repoOverride?: string
  ) => {
    const effectiveOwner = ownerOverride ?? owner;
    const effectiveRepo = repoOverride ?? repo;

    if (!effectiveOwner || !effectiveRepo || !startDate || !endDate) {
      console.log('Owner, repo, and dates are required');
      return;
    }

    setIsAnalyzing(true);
    try {
      console.log('Fetching analysis data from API...');
      const repoName = `${effectiveOwner}/${effectiveRepo}`;
      const fromDate = new Date(projectDateBounds?.startDate ?? startDate);
      const toDate = new Date(projectDateBounds?.endDate ?? endDate);
      // Set to end of day for the end date
      toDate.setHours(23, 59, 59, 999);

      const response = await fetch(
        `http://localhost:8000/analyze?repo=${encodeURIComponent(repoName)}&from=${encodeURIComponent(
          fromDate.toISOString()
        )}&to=${encodeURIComponent(toDate.toISOString())}`
      );

      if (!response.ok) {
        throw new Error(
          `Failed to fetch analysis data: ${response.statusText}`
        );
      }

      const analysisResult = await response.json();
      console.log('Received analysis data:', analysisResult);

      setAnalysisData(analysisResult);
      setHasAnalyzed(true);
    } catch (error) {
      console.error('Error fetching analysis data:', error);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleTeamSelect = (fullRepo: string) => {
    const slashIndex = fullRepo.indexOf('/');
    const teamOwner = fullRepo.slice(0, slashIndex);
    const teamRepo = fullRepo.slice(slashIndex + 1);

    setSelectedProjectId(null);
    if (projectDateBounds) {
      setStartDate(projectDateBounds.startDate);
      setEndDate(projectDateBounds.endDate);
    }

    setOwner(teamOwner);
    setRepo(teamRepo);
    fetchAnalysisData(teamOwner, teamRepo);
  };

  const handleRefresh = () => {
    console.log('Refreshing data...');
    fetchAnalysisData();
  };

  const handleSwitchTeam = () => {
    setHasAnalyzed(false);
    setOwner('');
    setRepo('');
    setSelectedProjectId(null);
    if (projectDateBounds) {
      setStartDate(projectDateBounds.startDate);
      setEndDate(projectDateBounds.endDate);
    }
  };

  const handleProjectSelect = (id: string, start: string, end: string) => {
    setSelectedProjectId(id);
    setStartDate(start);
    setEndDate(end);
  };

  const handleProjectClear = () => {
    setSelectedProjectId(null);
    if (projectDateBounds) {
      setStartDate(projectDateBounds.startDate);
      setEndDate(projectDateBounds.endDate);
      return;
    }

    const fullFrom = analysisData.window.from.slice(0, 10);
    const fullTo = analysisData.window.to.slice(0, 10);
    setStartDate(fullFrom);
    setEndDate(fullTo);
  };

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />

      <Header
        hasAnalyzed={hasAnalyzed}
        onRefresh={handleRefresh}
        onChangeRepository={handleSwitchTeam}
      />

      <Container maxWidth="xl" sx={{ mt: 3, mb: 4 }}>
        {/* Team picker - shown until a team is selected and analysis starts */}
        {!hasAnalyzed &&
          !isAnalyzing &&
          (isLoadingTeams ? (
            <Paper
              sx={{
                p: 4,
                mb: 4,
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                gap: 2,
              }}
            >
              <CircularProgress />
              <Typography variant="body2" color="text.secondary">
                Loading teams...
              </Typography>
            </Paper>
          ) : teamsError ? (
            <Paper sx={{ p: 4, mb: 4 }}>
              <Typography color="error" variant="body1">
                {teamsError}
              </Typography>
            </Paper>
          ) : (
            <TeamPicker teams={teams} onSelect={handleTeamSelect} />
          ))}

        {/* Loading indicator */}
        {isAnalyzing && (
          <Paper
            sx={{
              p: 6,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 2,
            }}
          >
            <CircularProgress size={60} />
            <Typography variant="h6" color="text.secondary">
              Analyzing {owner}/{repo}...
            </Typography>
            <Typography variant="body2" color="text.secondary">
              This may take a moment for large repositories
            </Typography>
          </Paper>
        )}

        {/* Analysis results */}
        {hasAnalyzed && !isAnalyzing && (
          <>
            {/* Project filter bar */}
            <ProjectFilterBar
              projects={config.projects}
              selectedId={selectedProjectId}
              onSelect={handleProjectSelect}
              onClear={handleProjectClear}
            />

            {(() => {
              const repoKey = `${owner}/${repo}`;
              const teamEntry = teams.find((t) => t.repo === repoKey);
              const teamName = teamEntry?.teamName;
              return (
                <>
                  <Box sx={{ mb: 2 }}>
                    {teamName && (
                      <Typography
                        variant="h5"
                        component="h2"
                        sx={{ fontWeight: 600, mb: 0.5 }}
                      >
                        {teamName}
                      </Typography>
                    )}
                    <Typography variant="h6" component="h3" gutterBottom>
                      {data.contributors.length} Contributor
                      {data.contributors.length !== 1 ? 's' : ''}
                    </Typography>
                    <Typography
                      variant="body2"
                      color="text.secondary"
                      sx={{ mb: 2 }}
                    >
                      Expand a contributor to see their individual activity.
                    </Typography>
                  </Box>

                  {data.contributors.map((contributor) => (
                    <UserSection
                      key={contributor.login}
                      contributor={contributor}
                      pullRequests={data.pull_requests}
                      issues={data.issues}
                      commits={data.commits || []}
                      branches={data.branches || []}
                      owner={owner}
                      repo={repo}
                      members={config.members}
                    />
                  ))}

                  {/* Footer */}
                  <Box
                    sx={{
                      mt: 4,
                      p: 3,
                      bgcolor: 'background.paper',
                      borderRadius: 1,
                      display: 'flex',
                      justifyContent: 'center',
                      alignItems: 'center',
                    }}
                  >
                    <Typography variant="body2" color="text.secondary">
                      Analysis window: {formatDate(data.window.from)} -{' '}
                      {formatDate(data.window.to)}
                    </Typography>
                  </Box>
                </>
              );
            })()}
          </>
        )}
      </Container>
    </ThemeProvider>
  );
}

export default App;
