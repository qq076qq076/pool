export const ballGroup = (number) => {
  if (number >= 1 && number <= 7) return 'SOLIDS';
  if (number >= 9 && number <= 15) return 'STRIPES';
  if (number === 8) return 'EIGHT';
  return 'CUE';
};

export const groupLabel = (group) => ({ OPEN: '開放球組', SOLIDS: '實球', STRIPES: '條紋球', EIGHT: '黑球' }[group]);

function opponent(player) { return player === 1 ? 2 : 1; }

function remainingGroup(activeNumbers, group) {
  return activeNumbers.some((number) => ballGroup(number) === group);
}

export function resolveTurn(match, shotLog, activeNumbers) {
  const player = match.currentPlayer;
  const isBreak = Boolean(match.isBreak);
  const playerGroup = match.groups[player] ?? 'OPEN';
  // activeNumbers 描述的是桿後桌面；首碰是否合法則必須以桿前仍存在的球判斷。
  const numbersBeforeShot = [...activeNumbers, ...shotLog.pocketed];
  const ownCleared = playerGroup !== 'OPEN' && !remainingGroup(numbersBeforeShot, playerGroup);
  const legalFirst = playerGroup === 'OPEN'
    ? ['SOLIDS', 'STRIPES'].includes(ballGroup(shotLog.firstContact))
    : ballGroup(shotLog.firstContact) === (ownCleared ? 'EIGHT' : playerGroup);
  const pocketedGroups = shotLog.pocketed.map(ballGroup);
  const blackPocketed = pocketedGroups.includes('EIGHT');
  const objectPocketed = pocketedGroups.some((group) => ['SOLIDS', 'STRIPES'].includes(group));
  // 預設採休閒規則：沒有進球的合法桿只換手，不升級成球在手；
  // 如此可避免新手因未碰庫而每桿都被迫重放白球。
  const foulReason = shotLog.cuePocketed ? '白球落袋' : !shotLog.firstContact ? '未碰到任何目標球' : !isBreak && !legalFirst ? '首碰非合法目標球' : null;

  if (isBreak && blackPocketed) {
    if (foulReason) {
      return { ...match, currentPlayer: opponent(player), phase: 'BALL_IN_HAND', ballInHand: true, isBreak: false, respotBlack: true, message: `開球黑球重擺；${foulReason}：玩家 ${opponent(player)} 球在手。` };
    }
    return { ...match, phase: 'AIMING', ballInHand: false, isBreak: false, respotBlack: true, message: `開球黑球重擺，玩家 ${player} 繼續。` };
  }

  if (isBreak) {
    if (foulReason) {
      return { ...match, currentPlayer: opponent(player), phase: 'BALL_IN_HAND', ballInHand: true, isBreak: false, message: `${foulReason}：玩家 ${opponent(player)} 球在手。` };
    }
    const nextPlayer = objectPocketed ? player : opponent(player);
    return { ...match, currentPlayer: nextPlayer, phase: 'AIMING', ballInHand: false, isBreak: false, message: objectPocketed ? `合法開球進球，玩家 ${player} 繼續；球組仍開放。` : `合法開球，換玩家 ${nextPlayer}；球組仍開放。` };
  }

  if (blackPocketed) {
    const blackIsLegal = ownCleared && !foulReason;
    return {
      ...match,
      phase: 'RESULT',
      winner: blackIsLegal ? player : opponent(player),
      ballInHand: false,
      message: blackIsLegal ? `玩家 ${player} 合法打進黑球，獲勝！` : `黑球進洞不合法：${foulReason ?? '尚未清空球組'}。玩家 ${opponent(player)} 獲勝。`,
    };
  }

  const assignedGroup = playerGroup === 'OPEN'
    ? pocketedGroups.find((group) => group === 'SOLIDS' || group === 'STRIPES')
    : null;
  const groups = assignedGroup
    ? { ...match.groups, [player]: assignedGroup, [opponent(player)]: assignedGroup === 'SOLIDS' ? 'STRIPES' : 'SOLIDS' }
    : match.groups;

  if (foulReason) {
    return {
      ...match,
      groups,
      currentPlayer: opponent(player),
      phase: 'BALL_IN_HAND',
      ballInHand: true,
      message: `${foulReason}：玩家 ${opponent(player)} 球在手。`,
    };
  }

  const targetGroup = playerGroup === 'OPEN' ? assignedGroup : (ownCleared ? 'EIGHT' : playerGroup);
  const continues = targetGroup && pocketedGroups.includes(targetGroup);
  const nextPlayer = continues ? player : opponent(player);
  return {
    ...match,
    groups,
    currentPlayer: nextPlayer,
    phase: 'AIMING',
    ballInHand: false,
    message: continues ? `合法進球，玩家 ${player} 繼續。` : `本桿合法，換玩家 ${nextPlayer}。`,
  };
}
