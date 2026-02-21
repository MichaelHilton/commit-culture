import type { FastifyPluginAsync } from 'fastify';
import { GitHubService } from '../services/github.js';
import { validateReposQuery } from '../utils/validation.js';

export const reposRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/repos', async (request, reply) => {
    try {
      const { org, filter } = validateReposQuery(request.query);

      const service = new GitHubService(process.env.GITHUB_TOKEN);
      const repos = await service.listOrgRepos(org, filter);

      return repos;
    } catch (error) {
      if (
        error instanceof Error &&
        error.message.includes('Missing required')
      ) {
        return reply.status(400).send({ error: error.message });
      }

      fastify.log.error(error);
      return reply.status(500).send({ error: 'Failed to list repositories' });
    }
  });
};
