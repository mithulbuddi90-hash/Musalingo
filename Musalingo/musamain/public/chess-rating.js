const INITIAL_RATINGS_BY_BAND = {
    unrated: 800,
    'under-800': 700,
    '800-1000': 900,
    '1000-1200': 1100,
    '1200-1400': 1300,
    '1400-plus': 1500
};

function normalizeRating(value, fallback) {
    const rating = Number(value);
    return Number.isFinite(rating) ? Math.max(100, Math.min(4000, Math.round(rating))) : fallback;
}

export function startingChessRating(band) {
    return Object.prototype.hasOwnProperty.call(INITIAL_RATINGS_BY_BAND, band)
        ? INITIAL_RATINGS_BY_BAND[band]
        : INITIAL_RATINGS_BY_BAND.unrated;
}

export function ensureChessRatings(profile) {
    if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
        throw new TypeError('A learner profile is required to initialize chess ratings.');
    }
    const chessCourse = Array.isArray(profile.courses)
        ? profile.courses.find((course) => course?.id === 'chess')
        : null;
    const band = chessCourse?.learningProfile?.eloRating
        || chessCourse?.learningProfile?.experience
        || 'unrated';
    const initialRating = startingChessRating(band);
    const current = profile.chessRatings && typeof profile.chessRatings === 'object'
        ? profile.chessRatings
        : {};
    profile.chessRatings = {
        puzzle: normalizeRating(current.puzzle, initialRating),
        match: normalizeRating(current.match, initialRating)
    };
    return profile.chessRatings;
}

export function calculateEloChange(rating, opponentRating, score, kFactor = 32) {
    const currentRating = normalizeRating(rating, 800);
    const opponent = normalizeRating(opponentRating, 800);
    if (!Number.isFinite(score) || score < 0 || score > 1) {
        throw new RangeError('Elo score must be between 0 and 1.');
    }
    if (!Number.isFinite(kFactor) || kFactor <= 0) {
        throw new RangeError('Elo K-factor must be a positive number.');
    }

    const expectedScore = 1 / (1 + (10 ** ((opponent - currentRating) / 400)));
    const delta = Math.round(kFactor * (score - expectedScore));
    return {
        rating: normalizeRating(currentRating + delta, currentRating),
        delta
    };
}

export function puzzleRatingForLevel(level) {
    const normalizedLevel = Math.max(1, Math.min(3, Math.round(Number(level) || 1)));
    return [800, 1200, 1600][normalizedLevel - 1];
}

export function puzzleDifficultyForRating(rating, curriculumLevel = 1) {
    const courseLevel = Math.max(1, Math.min(3, Math.round(Number(curriculumLevel) || 1)));
    const puzzleRating = normalizeRating(rating, 800);
    const ratingLevel = puzzleRating < 900 ? 1 : puzzleRating < 1400 ? 2 : 3;
    return Math.max(1, Math.min(3, Math.round((courseLevel + ratingLevel) / 2)));
}

export function applyChessPuzzleResult(profile, { attemptId, level, accuracy }) {
    if (typeof attemptId !== 'string' || !attemptId.trim()) {
        throw new TypeError('A unique chess puzzle attempt ID is required.');
    }
    if (!Number.isFinite(accuracy)) {
        throw new TypeError('Chess puzzle accuracy must be a finite number.');
    }
    const ratedAttempts = Array.isArray(profile.chessPuzzleRatedAttemptIds)
        ? profile.chessPuzzleRatedAttemptIds.filter((id) => typeof id === 'string')
        : [];
    const ratings = ensureChessRatings(profile);
    const opponentRating = puzzleRatingForLevel(level);
    if (ratedAttempts.includes(attemptId)) {
        return {
            alreadyRated: true,
            rating: ratings.puzzle,
            delta: 0,
            opponentRating
        };
    }

    const previousRating = ratings.puzzle;
    const result = calculateEloChange(previousRating, opponentRating, Math.max(0, Math.min(100, accuracy)) / 100);
    profile.chessRatings = { ...ratings, puzzle: result.rating };
    profile.chessPuzzleRatedAttemptIds = [...ratedAttempts, attemptId].slice(-500);
    return {
        alreadyRated: false,
        previousRating,
        rating: result.rating,
        delta: result.delta,
        opponentRating
    };
}

export function applyChessMatchResult(profile, { gameId, outcome, opponentRating }) {
    if (typeof gameId !== 'string' || !gameId.trim()) {
        throw new TypeError('A unique chess game ID is required to update the Match rating.');
    }
    const scores = { won: 1, drawn: 0.5, lost: 0 };
    if (!Object.prototype.hasOwnProperty.call(scores, outcome)) {
        throw new RangeError('Chess match outcome must be won, drawn, or lost.');
    }
    const ratedGames = Array.isArray(profile.chessMatchRatedGameIds)
        ? profile.chessMatchRatedGameIds.filter((id) => typeof id === 'string')
        : [];
    const ratings = ensureChessRatings(profile);
    if (ratedGames.includes(gameId)) {
        return {
            alreadyRated: true,
            rating: ratings.match,
            delta: 0
        };
    }

    const previousRating = ratings.match;
    const result = calculateEloChange(previousRating, opponentRating, scores[outcome]);
    profile.chessRatings = { ...ratings, match: result.rating };
    profile.chessMatchRatedGameIds = [...ratedGames, gameId].slice(-500);
    return {
        alreadyRated: false,
        previousRating,
        rating: result.rating,
        delta: result.delta
    };
}
