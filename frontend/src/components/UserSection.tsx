import React from 'react';
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Avatar,
  Box,
  Chip,
  Divider,
  Link,
  Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { Contributor, PullRequest, Issue, Commit, Branch } from '../types';
import { CommitsSection } from './CommitsSection';
import { PullRequestsSection } from './PullRequestsSection';
import { IssuesSection } from './IssuesSection';
import { BranchesSection } from './BranchesSection';

interface ClassMember {
  login: string;
  name: string;
  andrewId: string;
}

interface UserSectionProps {
  contributor: Contributor;
  pullRequests: PullRequest[];
  issues: Issue[];
  commits: Commit[];
  branches: Branch[];
  owner: string;
  repo: string;
  members: ClassMember[];
}

const SubSection: React.FC<{
  title: string;
  count: number;
  children: React.ReactNode;
}> = ({ title, count, children }) => (
  <Box sx={{ mb: 3 }}>
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
        {title}
      </Typography>
      <Chip label={count} size="small" variant="outlined" color="default" />
    </Box>
    {children}
  </Box>
);

export const UserSection: React.FC<UserSectionProps> = ({
  contributor,
  pullRequests,
  issues,
  commits,
  branches,
  owner,
  repo,
  members,
}) => {
  const { login } = contributor;
  const member = members.find((m) => m.login === login) ?? null;

  // Filter each category for this user
  const userCommits = commits.filter((c) => c.committer === login);
  const prsAuthored = pullRequests.filter((pr) => pr.author === login);
  const prsReviewed = pullRequests.filter((pr) => pr.reviewers.includes(login));
  const authoredOrReviewedPrNumbers = new Set<number>([
    ...prsAuthored.map((pr) => pr.number),
    ...prsReviewed.map((pr) => pr.number),
  ]);
  const committedPrNumbers = new Set<number>(
    userCommits
      .map((commit) => commit.pr)
      .filter((prNumber): prNumber is number => prNumber !== undefined)
  );
  const prsCommittedTo = pullRequests.filter(
    (pr) =>
      committedPrNumbers.has(pr.number) &&
      !authoredOrReviewedPrNumbers.has(pr.number)
  );
  const issuesCreated = issues.filter((i) => i.author === login);
  const issuesAssigned = issues.filter((i) => i.assignees.includes(login));
  const userBranches = branches.filter((b) => b.contributors.includes(login));

  const totalActivity =
    userCommits.length +
    prsAuthored.length +
    prsReviewed.length +
    issuesCreated.length +
    issuesAssigned.length;

  return (
    <Accordion sx={{ mb: 2 }} TransitionProps={{ unmountOnExit: true }}>
      <AccordionSummary
        expandIcon={<ExpandMoreIcon />}
        sx={{
          '& .MuiAccordionSummary-content': {
            alignItems: 'center',
            gap: 2,
            flexWrap: 'wrap',
          },
        }}
      >
        {/* Avatar + name */}
        <Avatar
          src={
            contributor.avatar_url ||
            `https://avatars.githubusercontent.com/${login}`
          }
          alt={login}
          sx={{ width: 36, height: 36 }}
        >
          {login ? login[0].toUpperCase() : ''}
        </Avatar>
        <Link
          href={`https://github.com/${login}`}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          sx={{ fontWeight: 700, fontSize: '1rem', textDecoration: 'none' }}
          color="inherit"
          underline="hover"
        >
          {login}
        </Link>

        {/* Name and Andrew ID from class config */}
        {member !== null && (
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
              {member.name}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              ({member.andrewId})
            </Typography>
          </Box>
        )}

        {/* Summary chips */}
        <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', ml: 1 }}>
          <Chip
            label={`${contributor.commits} commits`}
            size="small"
            color="primary"
            variant="outlined"
          />
          <Chip
            label={`${prsAuthored.length} PRs authored`}
            size="small"
            color="secondary"
            variant="outlined"
          />
          {prsReviewed.length > 0 && (
            <Chip
              label={`${prsReviewed.length} PRs reviewed`}
              size="small"
              color="secondary"
              variant="outlined"
            />
          )}
          {prsCommittedTo.length > 0 && (
            <Chip
              label={`${prsCommittedTo.length} PRs committed to`}
              size="small"
              color="secondary"
              variant="outlined"
            />
          )}
          <Chip
            label={`${issuesCreated.length} issues created`}
            size="small"
            color="warning"
            variant="outlined"
          />
          {issuesAssigned.length > 0 && (
            <Chip
              label={`${issuesAssigned.length} issues assigned`}
              size="small"
              color="warning"
              variant="outlined"
            />
          )}
          {userBranches.length > 0 && (
            <Chip
              label={`${userBranches.length} branches`}
              size="small"
              color="default"
              variant="outlined"
            />
          )}
        </Box>

        {totalActivity === 0 && (
          <Chip label="No activity" size="small" color="default" />
        )}
      </AccordionSummary>

      <AccordionDetails sx={{ pt: 2 }}>
        {/* Commits */}
        <SubSection title="Commits" count={userCommits.length}>
          <CommitsSection
            commits={userCommits}
            owner={owner}
            repo={repo}
            embedded
          />
        </SubSection>

        <Divider sx={{ my: 2 }} />

        {/* PRs Authored */}
        <SubSection title="Pull Requests Authored" count={prsAuthored.length}>
          <PullRequestsSection
            pullRequests={prsAuthored}
            issues={issues}
            owner={owner}
            repo={repo}
            embedded
          />
        </SubSection>

        <Divider sx={{ my: 2 }} />

        {/* PRs Reviewed */}
        <SubSection title="Pull Requests Reviewed" count={prsReviewed.length}>
          <PullRequestsSection
            pullRequests={prsReviewed}
            issues={issues}
            owner={owner}
            repo={repo}
            embedded
          />
        </SubSection>

        <Divider sx={{ my: 2 }} />

        {/* PRs Committed To */}
        <SubSection
          title="Pull Requests Committed To"
          count={prsCommittedTo.length}
        >
          <PullRequestsSection
            pullRequests={prsCommittedTo}
            issues={issues}
            owner={owner}
            repo={repo}
            embedded
          />
        </SubSection>

        <Divider sx={{ my: 2 }} />

        {/* Issues Created */}
        <SubSection title="Issues Created" count={issuesCreated.length}>
          <IssuesSection
            issues={issuesCreated}
            owner={owner}
            repo={repo}
            embedded
          />
        </SubSection>

        <Divider sx={{ my: 2 }} />

        {/* Issues Assigned */}
        <SubSection title="Issues Assigned" count={issuesAssigned.length}>
          <IssuesSection
            issues={issuesAssigned}
            owner={owner}
            repo={repo}
            embedded
          />
        </SubSection>

        <Divider sx={{ my: 2 }} />

        {/* Branches */}
        <SubSection title="Branches" count={userBranches.length}>
          <BranchesSection
            branches={userBranches}
            owner={owner}
            repo={repo}
            embedded
          />
        </SubSection>
      </AccordionDetails>
    </Accordion>
  );
};
