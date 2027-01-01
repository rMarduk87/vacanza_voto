export interface VacationOption {
  id: string;
  name: string;
  category?: VacationCategory;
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

export interface ByeRoundInfo {
  round: number; // 1-based, allineato a MatchItem.round
  vacation: VacationOption;
}

export interface PenaltyKick {
  attempt: number; // 1..5, poi 6+ ad oltranza
  scored: boolean;
}

export interface TiebreakerPenaltyShootout {
  teamAId: string;
  teamBId: string;
  kicksA: PenaltyKick[];
  kicksB: PenaltyKick[];
  winnerTeamId: string;
  suddenDeath: boolean;
}

export interface TiebreakerState {
  status: 'pending' | 'resolved';
  contenderIds: [string, string]; // le 2 squadre ammesse allo spareggio
  eliminatedIds: string[]; // es. la 3a peggiore eliminata
  votes?: Record<string, number>;
  shootout?: TiebreakerPenaltyShootout;
  winnerTeamId?: string;
}

export interface TournamentState {
  startedAt: string;
  status: 'setup' | 'in_progress' | 'completed';
  participantsCount: number;
  participantsConfirmed: boolean;
  vacations: VacationOption[];
  matches: MatchItem[];
  currentRound: number;
  byesByRound?: Record<number, VacationOption>;
  tiebreaker?: TiebreakerState | null;
}

export interface StandingEntry {
  teamId: string;
  teamName: string;
  points: number;
  wins: number;
  draws: number;
  losses: number;
  votesFor?: number;
  votesAgainst?: number;
  wonByTiebreaker?: boolean;
  tiebreakerMethod?: 'votes' | 'penalties';
}

export type VacationCategory =
  | 'Crociera'
  | 'Città + Mare'
  | 'Mare'
  | 'Città'
  | 'Stato';

export const VACATION_CATEGORIES: readonly VacationCategory[] = [
  'Crociera',
  'Città + Mare',
  'Mare',
  'Città',
  'Stato'
];

export function getCategoryIcon(category?: VacationCategory): string {
  switch (category) {
    case 'Crociera':
      return '🚢';
    case 'Città + Mare':
      return '🏙️🌊';
    case 'Mare':
      return '🏖️';
    case 'Città':
      return '🏙️';
    case 'Stato':
      return '🗺️';
    default:
      return '✈️';
  }
}

export function resolveTopTiebreaker(
  standings: StandingEntry[],
  matches: MatchItem[] = []
): {
  needsTiebreaker: boolean;
  contenders: [string, string] | null;
  eliminatedIds: string[];
} {
  if (standings.length < 2) {
    return { needsTiebreaker: false, contenders: null, eliminatedIds: [] };
  }

  const maxPoints = standings[0].points;
  const tiedTop = standings.filter(s => s.points === maxPoints);

  if (tiedTop.length < 2) {
    return { needsTiebreaker: false, contenders: null, eliminatedIds: [] };
  }

  const directMatchWinner = (aId: string, bId: string): string | null => {
    const match = matches.find(
      m =>
        m.confirmed &&
        m.score1 !== null &&
        m.score2 !== null &&
        ((m.team1Id === aId && m.team2Id === bId) ||
          (m.team1Id === bId && m.team2Id === aId))
    );
    if (!match || match.score1 === match.score2) return null;
    return match.score1! > match.score2! ? match.team1Id : match.team2Id;
  };

  if (tiedTop.length === 2) {
    const [a, b] = tiedTop;
    // Se una ha battuto l'altra nello scontro diretto, niente spareggio
    if (directMatchWinner(a.teamId, b.teamId) !== null) {
      return { needsTiebreaker: false, contenders: null, eliminatedIds: [] };
    }

    return {
      needsTiebreaker: true,
      contenders: [a.teamId, b.teamId],
      eliminatedIds: []
    };
  }

  // 3+ squadre a pari punti: ordina per vittorie/voti e separa le 2 davanti dalla 3ª peggiore
  const ordered = [...tiedTop].sort((a, b) => {
    if (b.wins !== a.wins) return b.wins - a.wins;
    const diffA = (a.votesFor ?? 0) - (a.votesAgainst ?? 0);
    const diffB = (b.votesFor ?? 0) - (b.votesAgainst ?? 0);
    if (diffB !== diffA) return diffB - diffA;
    return a.teamName.localeCompare(b.teamName);
  });

  const contenders: [string, string] = [ordered[0].teamId, ordered[1].teamId];
  const eliminatedIds = ordered.slice(2).map(s => s.teamId);

  return {
    needsTiebreaker: true,
    contenders,
    eliminatedIds
  };
}

export function simulatePenaltyShootout(
  teamAId: string,
  teamBId: string,
  hitProbability = 0.72
): TiebreakerPenaltyShootout {
  const kicksA: PenaltyKick[] = [];
  const kicksB: PenaltyKick[] = [];

  const scoreA = () => kicksA.filter(k => k.scored).length;
  const scoreB = () => kicksB.filter(k => k.scored).length;

  for (let i = 1; i <= 5; i++) {
    kicksA.push({ attempt: i, scored: Math.random() < hitProbability });
    const remB = 5 - (i - 1);
    if (scoreA() > scoreB() + remB) {
      return { teamAId, teamBId, kicksA, kicksB, winnerTeamId: teamAId, suddenDeath: false };
    }

    kicksB.push({ attempt: i, scored: Math.random() < hitProbability });
    const remAfterB = 5 - i;
    if (scoreB() > scoreA() + remAfterB) {
      return { teamAId, teamBId, kicksA, kicksB, winnerTeamId: teamBId, suddenDeath: false };
    }
  }

  if (scoreA() !== scoreB()) {
    return {
      teamAId,
      teamBId,
      kicksA,
      kicksB,
      winnerTeamId: scoreA() > scoreB() ? teamAId : teamBId,
      suddenDeath: false
    };
  }

  let attempt = 6;
  while (true) {
    const aScored = Math.random() < hitProbability;
    const bScored = Math.random() < hitProbability;
    kicksA.push({ attempt, scored: aScored });
    kicksB.push({ attempt, scored: bScored });

    if (aScored !== bScored) {
      return {
        teamAId,
        teamBId,
        kicksA,
        kicksB,
        winnerTeamId: aScored ? teamAId : teamBId,
        suddenDeath: true
      };
    }
    attempt++;
  }
}