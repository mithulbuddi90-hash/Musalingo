import test from 'node:test';
import assert from 'node:assert/strict';
import {
    applyChessPuzzleResult,
    applyChessMatchResult,
    calculateEloChange,
    ensureChessRatings,
    puzzleDifficultyForRating,
    puzzleRatingForLevel,
    startingChessRating
} from '../public/chess-rating.js';

test('initial ratings use the selected chess Elo band', () => {
    assert.equal(startingChessRating('unrated'), 800);
    assert.equal(startingChessRating('under-800'), 700);
    assert.equal(startingChessRating('1200-1400'), 1300);
    assert.equal(startingChessRating('1400-plus'), 1500);
    assert.equal(startingChessRating('toString'), 800);
});

test('puzzle and match ratings initialize independently and preserve existing values', () => {
    const profile = {
        courses: [{ id: 'chess', learningProfile: { eloRating: '1000-1200' } }],
        chessRatings: { puzzle: 1250 }
    };
    assert.deepEqual(ensureChessRatings(profile), { puzzle: 1250, match: 1100 });
});

test('Elo awards symmetric changes for equal-rated wins, draws, and losses', () => {
    assert.deepEqual(calculateEloChange(1000, 1000, 1), { rating: 1016, delta: 16 });
    assert.deepEqual(calculateEloChange(1000, 1000, 0.5), { rating: 1000, delta: 0 });
    assert.deepEqual(calculateEloChange(1000, 1000, 0), { rating: 984, delta: -16 });
});

test('puzzle rating adjusts the effective difficulty without overriding course progression', () => {
    assert.equal(puzzleRatingForLevel(1), 800);
    assert.equal(puzzleRatingForLevel(2), 1200);
    assert.equal(puzzleRatingForLevel(3), 1600);
    assert.equal(puzzleDifficultyForRating(700, 3), 2);
    assert.equal(puzzleDifficultyForRating(1500, 1), 2);
    assert.equal(puzzleDifficultyForRating(1500, 3), 3);
});

test('match rating updates independently and is idempotent per game', () => {
    const profile = { chessRatings: { puzzle: 1400, match: 1000 } };
    const first = applyChessMatchResult(profile, { gameId: 'game-1', outcome: 'won', opponentRating: 1000 });
    const second = applyChessMatchResult(profile, { gameId: 'game-1', outcome: 'lost', opponentRating: 1000 });
    assert.equal(first.rating, 1016);
    assert.equal(second.alreadyRated, true);
    assert.equal(profile.chessRatings.puzzle, 1400);
});

test('the same completed puzzle attempt cannot change rating twice', () => {
    const profile = { chessRatings: { puzzle: 1000, match: 1000 } };
    const first = applyChessPuzzleResult(profile, { attemptId: 'attempt-1', level: 1, accuracy: 100 });
    const second = applyChessPuzzleResult(profile, { attemptId: 'attempt-1', level: 1, accuracy: 0 });
    assert.equal(first.alreadyRated, false);
    assert.equal(second.alreadyRated, true);
    assert.equal(second.rating, first.rating);
});
