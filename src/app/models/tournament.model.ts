export interface VacationOption {
  id: string;
  name: string;
}

export interface MatchItem {
  id: string;
  round: number; // 1-based
  team1Id: string;
  team2Id: string;
  score1: number | null;
  score2: number | null;
  confirmed: boolean;
}

export interface StandingRow {
  position: number;
  teamId: string;
  teamName: string;
  points: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  votesFor: number;
  votesAgainst: number;
  isLeader: boolean;
  isEliminated: boolean;
}

export interface TournamentState {
  startedAt: string;
  status: 'setup' | 'in_progress' | 'completed';
  participantsCount: number;
  participantsConfirmed: boolean;
  vacations: VacationOption[];
  matches: MatchItem[];
  currentRound: number;
}

export interface ByeRoundInfo {
  round: number; // 1-based, allineato a MatchItem.round
  vacation: VacationOption;
}

export interface TournamentState {
  startedAt: string;
  status: 'setup' | 'in_progress' | 'completed';
  participantsCount: number;
  participantsConfirmed: boolean;
  vacations: VacationOption[];
  matches: MatchItem[];
  currentRound: number;
  byesByRound?: Record<number, VacationOption>; // opzionale, se vuoi persisterlo
}