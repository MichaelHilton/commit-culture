import { Octokit } from '@octokit/rest';
import type { PullRequest, Branch, Commit } from '../types/index.js';

export class GitHubService {
  private octokit: Octokit;
  private readonly abortController: AbortController;

  constructor(token?: string) {
    this.octokit = new Octokit({
      auth: token,
    });
    this.abortController = new AbortController();
  }

  /**
   * Cancel all ongoing operations
   */
  cancel(): void {
    this.abortController.abort();
  }

  /**
   * Parse CI status from a checkSuites GraphQL response node.
   * Returns a normalized status based on the check run conclusions and statuses.
   */
  private parseCIStatus(
    checkSuites: any
  ): 'success' | 'failure' | 'pending' | 'unknown' | 'none' {
    const checkRunNodes: any[] = [];
    const suites = checkSuites?.nodes || [];
    for (const suite of suites) {
      const runs = suite.checkRuns?.nodes || [];
      for (const r of runs) checkRunNodes.push(r);
    }

    if (checkRunNodes.length === 0) return 'none';

    const hasFailure = checkRunNodes.some(
      (run) =>
        (run.conclusion || '').toString().toLowerCase() === 'failure' ||
        (run.conclusion || '').toString().toLowerCase() === 'cancelled'
    );
    const hasSuccess = checkRunNodes.some(
      (run) => (run.conclusion || '').toString().toLowerCase() === 'success'
    );
    const hasPending = checkRunNodes.some((run) => {
      const s = (run.status || '').toString().toLowerCase();
      return (
        s === 'in_progress' ||
        s === 'queued' ||
        s === 'waiting' ||
        (run.conclusion || '').toString().toLowerCase() === 'neutral'
      );
    });

    if (hasPending) return 'pending';
    if (hasFailure) return 'failure';
    if (hasSuccess) return 'success';
    return 'unknown';
  }

  async getPullRequestsSince(
    owner: string,
    repo: string,
    since: Date,
    until?: Date
  ): Promise<PullRequest[]> {
    const pullRequests: PullRequest[] = [];
    const perPage = 100;
    let after: string | null = null;

    console.log(`🔍 Fetching pull requests from ${owner}/${repo} (graphql)...`);

    const query = `
      query($owner: String!, $repo: String!, $first: Int!, $after: String) {
        repository(owner: $owner, name: $repo) {
          pullRequests(
            first: $first,
            after: $after,
            orderBy: {field: CREATED_AT, direction: DESC}
          ) {
            pageInfo { hasNextPage endCursor }
            nodes {
              number
              title
              state
              isDraft
              url
              author { login }
              createdAt
              mergedAt
              closedAt
              additions
              deletions
              reviews(first: 100) {
                totalCount
                nodes { author { login } }
              }
              comments: comments(first: 1) { totalCount }
              closingIssuesReferences(first: 1) {
                nodes { number }
              }
              lastCommit: commits(last: 1) {
                nodes {
                  commit {
                    oid
                    checkSuites(first: 50) {
                      nodes {
                        checkRuns(first: 50) {
                          nodes { name conclusion status }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    `;

    let hasMore = true;
    while (hasMore) {
      console.log(`📄 Fetching PR page (up to ${perPage} PRs per page)...`);

      const result: any = await this.octokit.graphql(query, {
        owner,
        repo,
        first: perPage,
        after,
      });

      const connection = result.repository?.pullRequests;
      if (!connection) break;

      const nodes = connection.nodes || [];
      console.log(`📋 Processing ${nodes.length} pull requests...`);

      for (const pr of nodes) {
        const createdAt = new Date(pr.createdAt);

        // Stop if we've gone past our date range
        if (createdAt < since) {
          console.log(
            `⏹️  Reached PRs older than ${since.toISOString().split('T')[0]}, stopping scan`
          );
          return pullRequests;
        }

        // Skip if it's after our until date (if specified)
        if (until && createdAt > until) continue;

        const ciRaw = this.parseCIStatus(
          pr.lastCommit?.nodes?.[0]?.commit?.checkSuites
        );
        const ciStatus: 'success' | 'failure' | 'pending' | 'unknown' | 'none' =
          ciRaw === 'none' ? 'unknown' : ciRaw;

        const status: 'Open' | 'Closed' | 'Merged' | 'Draft' = (() => {
          if (pr.isDraft) return 'Draft';
          if (pr.mergedAt) return 'Merged';
          if (String(pr.state || '').toLowerCase() === 'closed')
            return 'Closed';
          return 'Open';
        })();

        pullRequests.push({
          number: pr.number,
          title: pr.title,
          author: pr.author?.login || 'unknown',
          created_at: pr.createdAt,
          merged_at: pr.mergedAt || undefined,
          closed_at: pr.closedAt || undefined,
          status,
          linked_issues: pr.closingIssuesReferences?.nodes?.[0]?.number
            ? [pr.closingIssuesReferences.nodes[0].number]
            : [],
          additions: pr.additions || 0,
          deletions: pr.deletions || 0,
          reviewers: Array.from(
            new Set(
              ((pr.reviews?.nodes || []) as any[])
                .map((r: any) => r.author?.login)
                .filter(Boolean) as string[]
            )
          ),
          ci_status: ciStatus,
          url: pr.url,
          comments: pr.comments?.totalCount || 0,
        });
      }

      hasMore = Boolean(connection.pageInfo?.hasNextPage);
      after = connection.pageInfo?.endCursor || null;
    }

    console.log(
      `🎉 Completed scanning! Found ${pullRequests.length} pull requests in date range`
    );
    return pullRequests;
  }

  async validateRepository(owner: string, repo: string): Promise<boolean> {
    try {
      await this.octokit.graphql(
        `query($owner: String!, $repo: String!) { repository(owner: $owner, name: $repo) { id } }`,
        { owner, repo }
      );
      return true;
    } catch (error) {
      const enhancedError = new Error(
        `Failed to validate repository ${owner}/${repo}`,
        {
          cause: error,
        }
      );
      console.warn(enhancedError.message, { cause: enhancedError.cause });
      return false;
    }
  }

  async getIssuesSince(
    owner: string,
    repo: string,
    since: Date,
    until?: Date
  ): Promise<any[]> {
    // Use GraphQL search to fetch issues and comment counts in bulk.
    const issues: any[] = [];
    const perPage = 50;
    let after: string | null = null;
    const sinceIso = since.toISOString().split('T')[0];
    const untilIso = until ? until.toISOString().split('T')[0] : null;

    console.log(`🔍 Fetching issues (graphql) from ${owner}/${repo}...`);

    const query = `
      query($queryString: String!, $first: Int!, $after: String) {
        search(query: $queryString, type: ISSUE, first: $first, after: $after) {
          issueCount
          pageInfo { hasNextPage endCursor }
          edges {
            node {
              ... on Issue {
                number
                title
                author { login }
                createdAt
                closedAt
                state
                comments { totalCount }
                assignees(first: 50) { nodes { login } }
                labels(first: 50) { nodes { name } }
                url
              }
            }
          }
        }
      }
    `;

    // Build search qualifier string. Use created range and is:issue to exclude PRs.
    let searchQual = `repo:${owner}/${repo} is:issue created:>=${sinceIso}`;
    if (untilIso) searchQual += ` created:<=${untilIso}`;
    // Sort by created desc to help early termination
    searchQual += ' sort:created-desc';

    let hasNext = true;
    do {
      const result: any = await this.octokit.graphql(query, {
        queryString: searchQual,
        first: perPage,
        after,
      });

      const res = result.search;
      const edges = res.edges || [];
      for (const edge of edges) {
        const node = edge.node;
        // Map GraphQL Issue node to existing issue shape
        const created_at = node.createdAt;
        const closed_at = node.closedAt || null;

        // ignore if created before since (defensive)
        if (new Date(created_at) < since) {
          // we've reached older issues; stop processing
          return issues;
        }

        // If until provided and created after until, skip
        if (until && new Date(created_at) > until) continue;

        issues.push({
          number: node.number,
          title: node.title,
          author: node.author?.login || 'unknown',
          created_at,
          closed_at,
          is_closed: String(node.state || '').toLowerCase() === 'closed',
          time_to_first_response_minutes: null,
          time_to_close_hours: closed_at
            ? Math.round(
                (new Date(closed_at).getTime() -
                  new Date(created_at).getTime()) /
                  (1000 * 60 * 60)
              )
            : null,
          assignees: (node.assignees?.nodes || []).map((n: any) => n.login),
          labels: (node.labels?.nodes || [])
            .map((l: any) => l.name)
            .filter(Boolean),
          linked_prs: [],
          url: node.url,
          comments: node.comments?.totalCount || 0,
        });
      }

      hasNext = Boolean(res.pageInfo?.hasNextPage);
      after = res.pageInfo?.endCursor || null;
    } while (hasNext);

    console.log(`🎉 Found ${issues.length} issues in date range (graphql)`);
    return issues;
  }

  /**
   * Fetch all commits for the default branch within a date range
   */
  async fetchCommitsForDefaultBranch(
    owner: string,
    repo: string,
    since: Date,
    until?: Date
  ): Promise<Commit[]> {
    const commits: Commit[] = [];
    const perPage = 100;
    let after: string | null = null;

    console.log(
      `🔍 Fetching commits for default branch of ${owner}/${repo} (graphql)...`
    );

    const query = `
      query($owner: String!, $repo: String!, $perPage: Int!, $after: String, $since: GitTimestamp, $until: GitTimestamp) {
        repository(owner: $owner, name: $repo) {
          defaultBranchRef {
            name
            target {
              ... on Commit {
                history(first: $perPage, after: $after, since: $since, until: $until) {
                  pageInfo { hasNextPage endCursor }
                  nodes {
                    oid
                    message
                    committedDate
                    additions
                    deletions
                    author { user { login } name }
                    associatedPullRequests(first: 1) {
                      nodes {
                        number
                        merged
                      }
                    }
                    checkSuites(first: 50) {
                      nodes {
                        checkRuns(first: 50) {
                          nodes {
                            name
                            conclusion
                            status
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    `;

    const sinceIso = since.toISOString();
    const untilIso = until ? until.toISOString() : undefined;

    let hasNext = true;
    do {
      const result: any = await this.octokit.graphql(query, {
        owner,
        repo,
        perPage,
        after,
        since: sinceIso,
        until: untilIso,
      });

      const history = result.repository?.defaultBranchRef?.target?.history;
      if (!history) break;

      const nodes = history.nodes || [];
      console.log(`📋 Processing ${nodes.length} commits from history page...`);

      for (const node of nodes) {
        const sha = node.oid;
        const additions = node.additions || 0;
        const deletions = node.deletions || 0;
        const message = node.message || '';
        const date = node.committedDate || new Date().toISOString();
        const committer =
          node.author?.user?.login || node.author?.name || 'unknown';

        // Determine CI status from check runs in the commit's check suites
        const ciRaw = this.parseCIStatus(node.checkSuites);
        const ciStatus: 'pass' | 'fail' | 'pending' | 'unknown' | 'none' =
          ciRaw === 'success' ? 'pass' : ciRaw === 'failure' ? 'fail' : ciRaw;

        // Find associated PR (if any)
        const associatedPR = node.associatedPullRequests?.nodes?.[0];
        const prNumber = associatedPR?.merged ? associatedPR.number : null;

        commits.push({
          sha,
          committer,
          message,
          date,
          additions,
          deletions,
          pr: prNumber,
          ci_status: ciStatus,
        });
      }

      hasNext = Boolean(history.pageInfo?.hasNextPage);
      after = history.pageInfo?.endCursor || null;
    } while (hasNext);

    console.log(
      `🎉 Completed fetching! Found ${commits.length} commits in date range`
    );
    return commits;
  }

  /**
   * Fetch branch details and aggregate commit counts across all branches in a single pass.
   * Replaces the separate fetchBranches and getCommitCountsAcrossBranches methods.
   * Returns branch info for the UI and a per-contributor commit count map (deduplicated by SHA).
   */
  async fetchBranchesAndCommitCounts(
    owner: string,
    repo: string,
    since: Date,
    until?: Date
  ): Promise<{ branches: Branch[]; commitCounts: Map<string, number> }> {
    console.log(
      `🌿 Fetching branches and commit counts for ${owner}/${repo} (graphql)...`
    );

    const branches: Branch[] = [];
    const commitCounts = new Map<string, number>();
    const seenShas = new Set<string>();

    const sinceIso = since.toISOString();
    const untilIso = until ? until.toISOString() : new Date().toISOString();

    // Step 1: Get default branch name + all branch names in one paginated query
    const listQuery = `
      query($owner: String!, $repo: String!, $after: String) {
        repository(owner: $owner, name: $repo) {
          defaultBranchRef { name }
          refs(first: 100, refPrefix: "refs/heads/", after: $after) {
            pageInfo { hasNextPage endCursor }
            nodes { name }
          }
        }
      }
    `;

    let defaultBranch = '';
    const branchNames: string[] = [];
    let hasNext = true;
    let after: string | null = null;

    try {
      while (hasNext) {
        const result: any = await this.octokit.graphql(listQuery, {
          owner,
          repo,
          after,
        });

        const repoData = result.repository;
        if (!repoData) break;

        // Capture default branch from first page
        if (!defaultBranch && repoData.defaultBranchRef?.name) {
          defaultBranch = repoData.defaultBranchRef.name;
        }

        const refsData = repoData.refs;
        if (!refsData) break;

        for (const node of refsData.nodes || []) {
          branchNames.push(node.name);
        }

        hasNext = refsData.pageInfo?.hasNextPage || false;
        after = refsData.pageInfo?.endCursor || null;
      }
    } catch (error: any) {
      console.error('❌ Failed to fetch branch list:', error?.message || error);
      return { branches: [], commitCounts: new Map() };
    }

    if (!defaultBranch) {
      console.warn('⚠️  Could not determine default branch');
      return { branches: [], commitCounts: new Map() };
    }

    console.log(
      `📊 Found ${branchNames.length} branches (default: ${defaultBranch})`
    );

    // Step 2: For each branch, fetch commit history + ahead/behind in one query
    const branchQuery = `
      query($owner: String!, $repo: String!, $branch: String!, $defaultBranch: String!, $since: GitTimestamp!, $until: GitTimestamp!) {
        repository(owner: $owner, name: $repo) {
          ref(qualifiedName: $branch) {
            target {
              ... on Commit {
                oid
                committedDate
                history(first: 100, since: $since, until: $until) {
                  pageInfo { hasNextPage endCursor }
                  nodes {
                    oid
                    author { name user { login } }
                  }
                }
              }
            }
            compare(headRef: $defaultBranch) {
              aheadBy
              behindBy
            }
          }
        }
      }
    `;

    for (const branchName of branchNames) {
      try {
        const isDefaultBranch = branchName === defaultBranch;
        const result: any = await this.octokit.graphql(branchQuery, {
          owner,
          repo,
          branch: `refs/heads/${branchName}`,
          defaultBranch: `refs/heads/${defaultBranch}`,
          since: sinceIso,
          until: untilIso,
        });

        const ref = result.repository?.ref;
        const target = ref?.target;
        const history = target?.history;
        const contributorsSet = new Set<string>();

        if (history?.nodes) {
          for (const node of history.nodes) {
            const sha = node.oid;
            const login =
              node.author?.user?.login || node.author?.name || 'unknown';

            // Track contributors for this branch display
            if (login) contributorsSet.add(login);

            // Deduplicated commit counting across all branches
            if (!seenShas.has(sha)) {
              seenShas.add(sha);
              if (!login.endsWith('[bot]')) {
                commitCounts.set(login, (commitCounts.get(login) || 0) + 1);
              }
            }
          }
        }

        const aheadBy = isDefaultBranch ? undefined : ref?.compare?.aheadBy;
        const behindBy = isDefaultBranch ? undefined : ref?.compare?.behindBy;

        branches.push({
          name: branchName,
          last_commit_sha: target?.oid || '',
          last_commit_date: target?.committedDate || new Date().toISOString(),
          contributors: Array.from(contributorsSet),
          ahead_by: aheadBy,
          behind_by: behindBy,
          url: `https://github.com/${owner}/${repo}/tree/${branchName}`,
        });

        console.log(
          `  ✅ Fetched branch: ${branchName} (${contributorsSet.size} contributors)`
        );
      } catch (error: any) {
        console.warn(
          `  ⚠️  Failed to fetch details for branch ${branchName}:`,
          error?.message || error
        );
      }
    }

    console.log(
      `🎉 Completed fetching ${branches.length} branches, ${commitCounts.size} contributors with ${seenShas.size} unique commits`
    );
    return { branches, commitCounts };
  }

  /**
   * List all repositories in a GitHub organization whose name contains
   * the given filter substring. Results are sorted alphabetically.
   */
  async listOrgRepos(
    org: string,
    filter: string
  ): Promise<{ repo: string; teamName: string }[]> {
    console.log(`🔍 Listing repos for org "${org}" with filter "${filter}"...`);

    const results: { repo: string; teamName: string }[] = [];
    let page = 1;
    const perPage = 100;
    let hasMore = true;

    while (hasMore) {
      const { data } = await this.octokit.repos.listForOrg({
        org,
        per_page: perPage,
        page,
        type: 'all',
      });

      for (const r of data) {
        if (r.name.includes(filter)) {
          results.push({ repo: `${org}/${r.name}`, teamName: r.name });
        }
      }

      hasMore = data.length === perPage;
      page++;
    }

    results.sort((a, b) => a.teamName.localeCompare(b.teamName));

    console.log(`🎉 Found ${results.length} repos matching filter`);
    return results;
  }
}
