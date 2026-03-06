import React from 'react';
import {
  Box,
  Button,
  Divider,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';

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

function hasSubProjects(p: Project): p is ProjectWithSubParts {
  return 'subProjects' in p;
}

interface ProjectFilterBarProps {
  projects: Project[];
  selectedId: string | null;
  onSelect: (id: string, startDate: string, endDate: string) => void;
  onClear: () => void;
}

export const ProjectFilterBar: React.FC<ProjectFilterBarProps> = ({
  projects,
  selectedId,
  onSelect,
  onClear,
}) => {
  return (
    <Box sx={{ mb: 2, p: 2, bgcolor: 'background.paper', borderRadius: 1, border: '1px solid', borderColor: 'divider' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, flexWrap: 'wrap' }}>
        <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
          Filter by project:
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
          Filtered locally (no GitHub refetch)
        </Typography>

        <ToggleButtonGroup
          value={selectedId}
          exclusive
          size="small"
          sx={{ flexWrap: 'wrap', gap: 0.5, '& .MuiToggleButtonGroup-grouped': { borderRadius: '4px !important', border: '1px solid rgba(0,0,0,0.12) !important', mx: '2px' } }}
        >
          {projects.map((project) => {
            if (hasSubProjects(project)) {
              const firstSub = project.subProjects[0];
              const lastSub = project.subProjects[project.subProjects.length - 1];
              const start = firstSub?.startDate ?? '';
              const end = lastSub?.endDate ?? '';

              return (
                <React.Fragment key={project.id}>
                  <ToggleButton
                    value={project.id}
                    onClick={() => onSelect(project.id, start, end)}
                    sx={{ fontWeight: 700 }}
                  >
                    {project.label}
                  </ToggleButton>
                  {project.subProjects.map((sub) => (
                    <ToggleButton
                      key={sub.id}
                      value={sub.id}
                      onClick={() => onSelect(sub.id, sub.startDate, sub.endDate)}
                    >
                      {sub.label}
                    </ToggleButton>
                  ))}
                  <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />
                </React.Fragment>
              );
            }

            return (
              <ToggleButton
                key={project.id}
                value={project.id}
                onClick={() => onSelect(project.id, project.startDate, project.endDate)}
              >
                {project.label}
              </ToggleButton>
            );
          })}
        </ToggleButtonGroup>

        <Button
          variant="outlined"
          size="small"
          onClick={onClear}
          disabled={selectedId === null}
          sx={{ ml: 'auto' }}
        >
          Clear
        </Button>
      </Box>
    </Box>
  );
};
