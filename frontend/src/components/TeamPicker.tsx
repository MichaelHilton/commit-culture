import React from 'react';
import { Paper, Typography, Box, Button } from '@mui/material';
import { Assessment } from '@mui/icons-material';

interface TeamEntry {
  repo: string;
  teamName: string;
}

interface TeamPickerProps {
  teams: TeamEntry[];
  onSelect: (repo: string) => void;
}

export const TeamPicker: React.FC<TeamPickerProps> = ({ teams, onSelect }) => {
  return (
    <Paper sx={{ p: 4, mb: 4 }}>
      <Typography variant="h5" component="h2" sx={{ mb: 1 }}>
        Select a Team
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Choose a team to analyze their repository activity.
      </Typography>
      <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
        {teams.map((team) => (
          <Button
            key={team.repo}
            variant="outlined"
            size="large"
            startIcon={<Assessment />}
            onClick={() => onSelect(team.repo)}
            sx={{ py: 1.5, px: 3 }}
          >
            {team.teamName}
          </Button>
        ))}
      </Box>
    </Paper>
  );
};
