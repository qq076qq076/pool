import { describe, expect, it } from 'vitest';
import { resolveTurn } from './rules.js';

const baseMatch = { currentPlayer: 1, groups: { 1: 'OPEN', 2: 'OPEN' }, phase: 'AIMING', ballInHand: false, winner: null };
const shot = (overrides = {}) => ({ firstContact: 1, pocketed: [], railContacts: [1], cuePocketed: false, ...overrides });

describe('8-ball 回合規則', () => {
  it('開放球組合法進球後分配實球並續桿', () => {
    const result = resolveTurn(baseMatch, shot({ pocketed: [1] }), [0, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(result.groups).toEqual({ 1: 'SOLIDS', 2: 'STRIPES' });
    expect(result.currentPlayer).toBe(1);
  });

  it('白球落袋時換手並給對手球在手', () => {
    const result = resolveTurn({ ...baseMatch, groups: { 1: 'SOLIDS', 2: 'STRIPES' } }, shot({ cuePocketed: true }), [0, 1, 8, 9]);
    expect(result.phase).toBe('BALL_IN_HAND');
    expect(result.currentPlayer).toBe(2);
  });

  it('首碰對方球時判犯規', () => {
    const result = resolveTurn({ ...baseMatch, groups: { 1: 'SOLIDS', 2: 'STRIPES' } }, shot({ firstContact: 9 }), [0, 1, 8, 9]);
    expect(result.message).toContain('首碰非合法');
    expect(result.ballInHand).toBe(true);
  });

  it('合法但未進球時只換手，不要求重放白球', () => {
    const result = resolveTurn({ ...baseMatch, isBreak: false }, shot({ pocketed: [], railContacts: [] }), [0, 1, 8, 9]);
    expect(result.currentPlayer).toBe(2);
    expect(result.phase).toBe('AIMING');
    expect(result.ballInHand).toBe(false);
  });

  it('清空球組後合法進黑球獲勝', () => {
    const result = resolveTurn({ ...baseMatch, groups: { 1: 'SOLIDS', 2: 'STRIPES' } }, shot({ firstContact: 8, pocketed: [8] }), [0, 8, 9]);
    expect(result.winner).toBe(1);
  });

  it('未清空球組前打黑球立即落敗', () => {
    const result = resolveTurn({ ...baseMatch, groups: { 1: 'SOLIDS', 2: 'STRIPES' } }, shot({ firstContact: 8, pocketed: [8] }), [0, 1, 8, 9]);
    expect(result.winner).toBe(2);
  });

  it('開球未碰到目標球時犯規', () => {
    const result = resolveTurn({ ...baseMatch, isBreak: true }, shot({ firstContact: null, railContacts: [] }), [0, 1, 2, 3, 8]);
    expect(result.phase).toBe('BALL_IN_HAND');
    expect(result.message).toContain('未碰到任何目標球');
  });

  it('開球進球後續桿但球組保持開放', () => {
    const result = resolveTurn({ ...baseMatch, isBreak: true }, shot({ pocketed: [1] }), [0, 2, 8, 9]);
    expect(result.currentPlayer).toBe(1);
    expect(result.groups[1]).toBe('OPEN');
  });

  it('合法開球黑球進洞會重擺而非直接判勝', () => {
    const result = resolveTurn({ ...baseMatch, isBreak: true }, shot({ pocketed: [8, 1] }), [0, 2, 9]);
    expect(result.respotBlack).toBe(true);
    expect(result.winner).toBeNull();
  });
});
