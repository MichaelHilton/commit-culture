import { useState, useEffect, useRef } from 'react';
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

function App() {
  const [data, setData] = useState(mockAnalysisData);
  const [owner, setOwner] = useState('');
  const [repo, setRepo] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [hasAnalyzed, setHasAnalyzed] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null
  );
  const skipAutoFetch = useRef(false);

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

  const [startDate, setStartDate] = useState(getDefaultStartDate());
  const [endDate, setEndDate] = useState(getDefaultEndDate());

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
      const fromDate = new Date(startDate);
      const toDate = new Date(endDate);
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

      setData(analysisResult);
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
    setOwner(teamOwner);
    setRepo(teamRepo);
    fetchAnalysisData(teamOwner, teamRepo);
  };

  // Only automatically re-fetch when dates change (after initial analysis)
  // Skip if the date change came from the project filter bar
  useEffect(() => {
    if (skipAutoFetch.current) {
      skipAutoFetch.current = false;
      return;
    }
    if (hasAnalyzed && owner && repo) {
      fetchAnalysisData();
    }
  }, [startDate, endDate]);

  const handleRefresh = () => {
    console.log('Refreshing data...');
    fetchAnalysisData();
  };

  const handleSwitchTeam = () => {
    setHasAnalyzed(false);
    setOwner('');
    setRepo('');
  };

  const handleProjectSelect = (id: string, start: string, end: string) => {
    skipAutoFetch.current = true;
    setSelectedProjectId(id);
    setStartDate(start);
    setEndDate(end);
  };

  const handleProjectClear = () => {
    setSelectedProjectId(null);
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
