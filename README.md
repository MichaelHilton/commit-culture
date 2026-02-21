# Commit Culture

A web application that analyzes GitHub repositories to assess team collaboration and development culture. View detailed metrics about pull requests, issues, and contributor activity through an interactive dashboard.

## Features

- 📊 **Pull Request Analysis**: View PR metrics including lines changed, review activity, and merge patterns
- 🔗 **Issue Tracking**: Browse and analyze GitHub issues with sorting capabilities
- 👥 **Team Collaboration**: Track contributor activity, commits, and participation metrics
- 🌐 **Interactive Dashboard**: Modern React UI with real-time GitHub API integration

## Installation

### Prerequisites

- **Node.js 22+** and **npm 10+**
- GitHub Personal Access Token (recommended for better rate limits)

### Setup

1. **Clone and install**:

   ```bash
   git clone https://github.com/ChrisTimperley/commit-culture.git
   cd commit-culture
   npm install
   ```

2. **Configure GitHub token** (optional but recommended):

   ```bash
   # Create environment file
   echo "GITHUB_TOKEN=your_github_token_here" > .env
   ```

3. **Start the application**:

   ```bash
   npm run dev
   ```

4. **Open your browser** to `http://localhost:3000`

## Usage

1. **Enter a repository**: Type in any public GitHub repository (e.g., `microsoft/vscode`)
2. **View the analysis**: Browse through pull requests, issues, and contributor metrics
3. **Change repositories**: Use the "Change Repository" button in the header to analyze different repos

## Class Configuration (`classConfig.json`)

The `classConfig.json` file at the project root configures grading-specific metadata: team names, student identities, and project date ranges. Edit it directly — no code changes needed.

### Structure

```json
{
  "org": "cmu-313",
  "repoFilter": "nodebb-spring-26",
  "members": [
    {
      "login": "github-login",
      "name": "Full Name",
      "andrewId": "andrewid"
    }
  ],
  "projects": [
    {
      "id": "P1",
      "label": "Project 1",
      "startDate": "YYYY-MM-DD",
      "endDate": "YYYY-MM-DD"
    },
    {
      "id": "P2",
      "label": "Project 2",
      "subProjects": [
        {
          "id": "P2A",
          "label": "P2A",
          "startDate": "YYYY-MM-DD",
          "endDate": "YYYY-MM-DD"
        },
        {
          "id": "P2B",
          "label": "P2B",
          "startDate": "YYYY-MM-DD",
          "endDate": "YYYY-MM-DD"
        },
        {
          "id": "P2C",
          "label": "P2C",
          "startDate": "YYYY-MM-DD",
          "endDate": "YYYY-MM-DD"
        }
      ]
    }
  ]
}
```

### Fields

**`org`** — The GitHub organization slug (e.g., `"cmu-313"`). The app queries all repositories in this org at startup.

**`repoFilter`** — A substring used to filter which repos are shown as team buttons (e.g., `"nodebb-spring-26"` matches all repos whose name contains that string). Use an empty string (`""`) to show all repos in the org.

**`members`** — Student roster. Each entry is matched by GitHub login and displayed alongside their activity.

- `login`: GitHub username (case-sensitive)
- `name`: full name shown in the UI
- `andrewId`: Andrew ID shown in parentheses next to the name

**`projects`** — Date-range presets shown as filter buttons above the contributor list. Clicking a button sets the start/end date fields; click **Analyze** to fetch data for that range.

- Simple project: provide `startDate` and `endDate` directly.
- Project with sub-parts: provide a `subProjects` array instead. The parent button spans from the first sub-part's `startDate` to the last sub-part's `endDate`.
- All dates use `YYYY-MM-DD` format.

### Example

```json
{
  "org": "cmu-cs",
  "repoFilter": "team-",
  "members": [
    { "login": "jdoe42", "name": "Jane Doe", "andrewId": "jdoe" },
    { "login": "bsmith99", "name": "Bob Smith", "andrewId": "bsmith" }
  ],
  "projects": [
    {
      "id": "P1",
      "label": "Project 1",
      "startDate": "2025-01-13",
      "endDate": "2025-02-07"
    },
    {
      "id": "P2",
      "label": "Project 2",
      "subProjects": [
        {
          "id": "P2A",
          "label": "P2A",
          "startDate": "2025-02-10",
          "endDate": "2025-02-28"
        },
        {
          "id": "P2B",
          "label": "P2B",
          "startDate": "2025-03-03",
          "endDate": "2025-03-21"
        },
        {
          "id": "P2C",
          "label": "P2C",
          "startDate": "2025-03-24",
          "endDate": "2025-04-11"
        }
      ]
    },
    {
      "id": "P3",
      "label": "Project 3",
      "startDate": "2025-04-14",
      "endDate": "2025-04-30"
    }
  ]
}
```

## GitHub Token Setup

For private repositories and higher rate limits, create a Personal Access Token:

1. Go to [GitHub Settings > Personal Access Tokens](https://github.com/settings/tokens)
2. Click "Generate new token (classic)"
3. Select scopes: `public_repo` (or `repo` for private repositories)
4. Copy the token and add it to your `.env` file

## Development

### Available Scripts

- `npm run dev` - Start development server (frontend + backend)
- `npm run build` - Build the application
- `npm run test` - Run tests
- `npm run lint` - Check code style

### DevContainer Support

This project includes VS Code DevContainer configuration for a complete development environment.

## License

This project is licensed under the GNU General Public License v3.0 - see the [LICENSE](LICENSE) file for details.
