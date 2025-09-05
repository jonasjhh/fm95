// matchEngine.js - Realistic Football Match Simulation
const RANDOMNESS_FACTOR = 0.1;
const HOME_ADVANTAGE = 0.1;
const MAX_EXTRA_MINUTES = 8;

// Match state constants
const FIELD_ZONES = {
    DEF_THIRD: 0,
    MID_THIRD: 1,
    ATT_THIRD: 2
};

const POSSESSION_TYPES = {
    OPEN_PLAY: 'open_play',
    CORNER: 'corner',
    FREE_KICK: 'free_kick',
    PENALTY: 'penalty',
    THROW_IN: 'throw_in',
    GOAL_KICK: 'goal_kick'
};

// Action weight configuration
const ACTION_WEIGHTS = {
    [FIELD_ZONES.DEF_THIRD]: [
        { action: 'short_pass', weight: 40 },
        { action: 'long_ball', weight: 25 },
        { action: 'clearance', weight: 20 },
        { action: 'dribble', weight: 10 },
        { action: 'lose_possession', weight: 5 }
    ],

    [FIELD_ZONES.MID_THIRD]: [
        { action: 'pass_forward', weight: 35 },
        { action: 'pass_sideways', weight: 25 },
        { action: 'through_ball', weight: 15 },
        { action: 'dribble', weight: 15 },
        { action: 'lose_possession', weight: 10 }
    ],

    [FIELD_ZONES.ATT_THIRD]: [
        { action: 'shot', weight: 30 },
        { action: 'cross', weight: 25 },
        { action: 'dribble', weight: 20 },
        { action: 'pass_back', weight: 15 },
        { action: 'lose_possession', weight: 10 }
    ]
};

class MatchState {
    constructor(homeTeam, awayTeam) {
        this.homeTeam = homeTeam;
        this.awayTeam = awayTeam;
        this.minute = 0;
        this.possession = 'home'; // 'home' or 'away'
        this.ballZone = FIELD_ZONES.MID_THIRD;
        this.possessionType = POSSESSION_TYPES.OPEN_PLAY;
        this.lastAction = null;
        this.events = [];
        this.homeScore = 0;
        this.awayScore = 0;
        this.playerCards = new Map(); // Track cards per player
        this.redCardedPlayers = new Set(); // Track red carded players
    }

    getPossessingTeam() {
        return this.possession === 'home' ? this.homeTeam : this.awayTeam;
    }

    getDefendingTeam() {
        return this.possession === 'home' ? this.awayTeam : this.homeTeam;
    }

    switchPossession() {
        this.possession = this.possession === 'home' ? 'away' : 'home';
    }

    addEvent(event) {
        this.events.push({
            minute: this.minute,
            possession: this.possession,
            zone: this.ballZone,
            ...event
        });
    }
}

// Helper functions for team stats
function sumPosition(players) {
    return players.reduce((sum, p) => sum + p, 0);
}

function applyRandomness(value) {
    const variation = value * RANDOMNESS_FACTOR;
    return value + (Math.random() * 2 - 1) * variation;
}

function applyHomeAdvantage(value, isHome) {
    return isHome ? value * (1 + HOME_ADVANTAGE) : value;
}

function calculateTeamStats(team, isHome) {
    return {
        GK: applyHomeAdvantage(applyRandomness(sumPosition(team.GK)), isHome),
        DEF: applyHomeAdvantage(applyRandomness(sumPosition(team.DEF)), isHome),
        MID: applyHomeAdvantage(applyRandomness(sumPosition(team.MID)), isHome),
        ATK: applyHomeAdvantage(applyRandomness(sumPosition(team.ATK)), isHome),
    };
}

// Player selection functions
function selectRandomPlayer(teamData, positions) {
    const availablePlayers = [];
    positions.forEach(pos => {
        if (teamData.players[pos]) {
            availablePlayers.push(...teamData.players[pos]);
        }
    });
    return availablePlayers[Math.floor(Math.random() * availablePlayers.length)];
}

function selectDefender(teamData) {
    return selectRandomPlayer(teamData, ['defence']);
}

function selectMidfielder(teamData) {
    return selectRandomPlayer(teamData, ['midfield']);
}

function selectAttacker(teamData) {
    return selectRandomPlayer(teamData, ['attack', 'midfield']);
}

function selectGoalkeeper(teamData) {
    return selectRandomPlayer(teamData, ['goalkeeper']);
}

// Action outcome handlers
function handleTackleOutcome(matchState, tackler, tackled) {
    // Add the tackle event
    matchState.addEvent({
        type: 'tackle',
        player: tackler,
        minute: matchState.minute
    });

    // Check for injury to the tackled player
    const injuryType = checkForInjury(tackled);
    if (injuryType) {
        matchState.addEvent({
            type: 'injury',
            injuryType: injuryType,
            player: tackled,
            minute: matchState.minute
        });
    }

    // Switch possession to the tackling team
    matchState.switchPossession();
}

function handleFoulOutcome(matchState, fouler, fouled, isInPenaltyArea = false) {
    // Determine foul type and add event
    const foulEvent = {
        type: 'foul',
        player: fouler,
        minute: matchState.minute
    };

    if (isInPenaltyArea) {
        foulEvent.subType = 'penalty_area';
        matchState.possessionType = POSSESSION_TYPES.PENALTY;
    } else {
        matchState.possessionType = POSSESSION_TYPES.FREE_KICK;
    }

    matchState.addEvent(foulEvent);

    // Check for card
    const cardType = checkForCard(matchState, fouler);
    if (cardType) {
        matchState.addEvent({
            type: 'card',
            cardType: cardType,
            player: fouler,
            minute: matchState.minute
        });
    }

    // Possession stays with fouled team (no switch needed)
}

function handleSuccessfulDribble(matchState, dribbler) {
    matchState.addEvent({
        type: 'dribble',
        success: true,
        player: dribbler,
        minute: matchState.minute
    });
}

function handleInterception(matchState, interceptor) {
    matchState.addEvent({
        type: 'interception',
        player: interceptor,
        minute: matchState.minute
    });
    matchState.switchPossession();
}

function handleClearance(matchState, clearer) {
    matchState.addEvent({
        type: 'clearance',
        player: clearer,
        minute: matchState.minute
    });

    const random = Math.random();
    if (random < 0.05) {
        // Clearance results in corner
        matchState.possessionType = POSSESSION_TYPES.CORNER;
        // Possession stays with attacking team
    } else if (random < 0.25) {
        // 20% chance clearance goes out of bounds → throw-in
        const throwInTaker = selectDefender(matchState.getDefendingTeam());

        matchState.addEvent({
            type: 'throw_in',
            player: throwInTaker,
            minute: matchState.minute,
        });

        // Determine zone based on where ball went out
        matchState.ballZone = matchState.ballZone === FIELD_ZONES.ATT_THIRD ? FIELD_ZONES.ATT_THIRD : FIELD_ZONES.MID_THIRD;

        // Possession switches to team awarded throw-in
        matchState.possession = matchState.possession === 'home' ? 'away' : 'home';
        matchState.possessionType = POSSESSION_TYPES.OPEN_PLAY;

    } else {
        // Normal clearance to midfield, possession switches
        matchState.switchPossession();
        matchState.ballZone = FIELD_ZONES.MID_THIRD;
    }
}

function handleThroughBall(matchState, passer) {
    if (Math.random() < 0.6) {
        // Successful through ball
        matchState.ballZone = FIELD_ZONES.ATT_THIRD;
        const receiver = selectAttacker(matchState.getPossessingTeam());
        matchState.addEvent({
            type: 'pass',
            subType: 'through',
            player: passer,
            receiver: receiver,
            minute: matchState.minute
        });
    } else {
        // Through ball intercepted
        const defender = selectDefender(matchState.getPossessingTeam());
        handleInterception(matchState, defender);
    }
}

function handleDribbleAttempt(matchState, dribbler, zone) {
    // Calculate success rate based on dribbler skill
    const skill = dribbler.skill || 50; // default if skill undefined
    let baseSuccess = zone === FIELD_ZONES.DEF_THIRD ? 0.7 :
        zone === FIELD_ZONES.MID_THIRD ? 0.6 : 0.5;
    const successRate = Math.min(0.95, baseSuccess + (skill - 50) * 0.005); // scale with skill

    if (Math.random() < successRate) {
        // Successful dribble
        handleSuccessfulDribble(matchState, dribbler);

        if (zone === FIELD_ZONES.DEF_THIRD) {
            matchState.ballZone = FIELD_ZONES.MID_THIRD;
        }

    } else {
        // Dribble failed - check for foul
        const defender = selectDefender(matchState.getDefendingTeam());

        // Determine if foul occurs based on zone
        let foulProbability = zone === FIELD_ZONES.ATT_THIRD ? 0.15 :
            zone === FIELD_ZONES.MID_THIRD ? 0.08 : 0.03;

        if (Math.random() < foulProbability) {
            // Foul occurred
            let isPenalty = zone === FIELD_ZONES.ATT_THIRD && Math.random() < 0.05; // rare penalty
            handleFoulOutcome(matchState, defender, dribbler, isPenalty);

            // Chance of injury after foul - affected by fitness
            let foulInjuryProbability = 0.02; // 2% base chance per foul
            if (dribbler.fitness !== undefined && dribbler.fitness < 75) {
                foulInjuryProbability *= 1.5; // 50% more likely
            }

            if (Math.random() < foulInjuryProbability) {
                const injuryType = checkForInjury(dribbler);
                if (injuryType) {
                    matchState.addEvent({
                        type: 'injury',
                        player: dribbler,
                        injuryType,
                        minute: matchState.minute
                    });
                }
            }

        } else {
            // Clean tackle
            handleTackleOutcome(matchState, defender, dribbler);

            // Move ball to midfield if attacking third
            if (zone === FIELD_ZONES.ATT_THIRD) {
                matchState.ballZone = FIELD_ZONES.MID_THIRD;
            }
        }
    }
}


// Generic play simulation function
function simulateZonePlay(matchState, zone) {
    const actions = ACTION_WEIGHTS[zone];
    const selectedAction = weightedRandomSelect(actions);

    // Get appropriate player for the zone
    let player;
    switch (zone) {
        case FIELD_ZONES.DEF_THIRD:
            player = Math.random() < 0.7 ?
                selectDefender(matchState.getPossessingTeam()) :
                selectMidfielder(matchState.getPossessingTeam());
            break;
        case FIELD_ZONES.MID_THIRD:
            player = selectMidfielder(matchState.getPossessingTeam());
            break;
        case FIELD_ZONES.ATT_THIRD:
            player = selectAttacker(matchState.getPossessingTeam());
            break;
    }

    // Handle the selected action
    handleZoneAction(matchState, selectedAction, player, zone);
}

// Action handler that routes to specific logic
function handleZoneAction(matchState, action, player, zone) {
    switch (action) {
        case 'short_pass':
            matchState.ballZone = FIELD_ZONES.MID_THIRD;
            matchState.addEvent({
                type: 'pass',
                subType: 'short',
                player: player,
                minute: matchState.minute
            });
            break;

        case 'long_ball':
            matchState.ballZone = FIELD_ZONES.ATT_THIRD;
            matchState.addEvent({
                type: 'pass',
                subType: 'long',
                player: player,
                minute: matchState.minute
            });
            break;

        case 'clearance':
            handleClearance(matchState, player);
            break;

        case 'pass_forward':
            matchState.ballZone = FIELD_ZONES.ATT_THIRD;
            matchState.addEvent({
                type: 'pass',
                subType: 'forward',
                player: player,
                minute: matchState.minute
            });
            break;

        case 'pass_sideways':
            matchState.addEvent({
                type: 'pass',
                subType: 'sideways',
                player: player,
                minute: matchState.minute
            });
            break;

        case 'through_ball':
            handleThroughBall(matchState, player);
            break;

        case 'shot':
            simulateShot(matchState, player);
            break;

        case 'cross':
            simulateCross(matchState, player);
            break;

        case 'dribble':
            handleDribbleAttempt(matchState, player, zone);
            break;

        case 'pass_back':
            matchState.ballZone = FIELD_ZONES.MID_THIRD;
            matchState.addEvent({
                type: 'pass',
                subType: 'back',
                player: player,
                minute: matchState.minute
            });
            break;

        case 'lose_possession':
            const defender = selectDefender(matchState.getPossessingTeam());
            handleInterception(matchState, defender);
            if (zone === FIELD_ZONES.ATT_THIRD) {
                matchState.ballZone = FIELD_ZONES.DEF_THIRD;
            }
            break;
    }
}

// Main simulation functions
function simulatePossession(matchState) {
    // Determine action based on current zone and possession type
    switch (matchState.possessionType) {
        case POSSESSION_TYPES.CORNER:
            simulateCorner(matchState);
            break;
        case POSSESSION_TYPES.FREE_KICK:
            simulateFreeKick(matchState);
            break;
        case POSSESSION_TYPES.PENALTY:
            simulatePenalty(matchState);
            break;
        case POSSESSION_TYPES.GOAL_KICK:
            simulateGoalKick(matchState);
            break;
        case POSSESSION_TYPES.THROW_IN:
            simulateThrowIn(matchState);
            break;
        default:
            simulateOpenPlay(matchState);
            break;
    }
}

function simulateOpenPlay(matchState) {
    simulateZonePlay(matchState, matchState.ballZone);
}

function simulateThrowIn(matchState) {
    const thrower = Math.random() < 0.5 ?
        selectDefender(matchState.getPossessingTeam()) : selectMidfielder(matchState.getPossessingTeam());

    matchState.addEvent({
        type: 'throw_in',
        player: thrower,
        minute: matchState.minute
    });

    // Simple throw-in logic
    if (Math.random() < 0.7) {
        // Throw completed
        matchState.ballZone = FIELD_ZONES.MID_THIRD;
    } else {
        // Throw intercepted
        matchState.switchPossession();
    }

    matchState.possessionType = POSSESSION_TYPES.OPEN_PLAY;
}

function simulateFreeKick(matchState) {
    const freeKickTaker = selectMidfielder(matchState.getPossessingTeam());

    matchState.addEvent({
        type: 'free_kick',
        player: freeKickTaker,
        minute: matchState.minute
    });

    if (matchState.ballZone === FIELD_ZONES.ATT_THIRD) {
        // Dangerous free kick - could be shot or cross
        if (Math.random() < 0.4) {
            simulateShot(matchState, freeKickTaker);
        } else {
            // Cross from free kick
            const receiver = selectAttacker(matchState.getPossessingTeam());
            if (Math.random() < 0.3) {
                matchState.addEvent({
                    type: 'header',
                    player: receiver,
                    minute: matchState.minute
                });
                simulateShot(matchState, receiver);
            }
        }
    }

    // Regular free kick - continue play
    matchState.possessionType = POSSESSION_TYPES.OPEN_PLAY;
}

function simulatePenalty(matchState) {
    const penaltyTaker = selectAttacker(matchState.getPossessingTeam());
    const goalkeeper = selectGoalkeeper(matchState.getDefendingTeam());

    matchState.addEvent({
        type: 'penalty',
        player: penaltyTaker,
        minute: matchState.minute
    });

    // Penalty is harder to save than regular shot
    if (Math.random() < 0.8) {
        // Penalty scored
        if (matchState.possession === 'home') {
            matchState.homeScore++;
        } else {
            matchState.awayScore++;
        }

        matchState.addEvent({
            type: 'goal',
            subType: 'penalty',
            player: penaltyTaker,
            minute: matchState.minute
        });
    } else {
        // Penalty saved or missed
        if (Math.random() < 0.6) {
            matchState.addEvent({
                type: 'penalty_save',
                player: goalkeeper,
                shooter: penaltyTaker,
                minute: matchState.minute
            });
        } else {
            matchState.addEvent({
                type: 'penalty_miss',
                player: penaltyTaker,
                minute: matchState.minute
            });
        }
    }

    // Reset to center circle
    matchState.ballZone = FIELD_ZONES.MID_THIRD;
    matchState.switchPossession();
    matchState.possessionType = POSSESSION_TYPES.OPEN_PLAY;
}

function simulateShot(matchState, shooter) {
    // Calculate combined attacking strength (all attackers + some midfielders)
    const attackingTeam = matchState.getPossessingTeam();
    const defendingTeam = matchState.getDefendingTeam();

    // Get combined attacking strength
    const attackers = attackingTeam.players.attack || [];
    const midfielders = attackingTeam.players.midfield || [];

    const attackingStrength = attackers.reduce((sum, p) => sum + p.skill, 0) +
        midfielders.reduce((sum, p) => sum + p.skill * 0.5, 0); // Midfielders contribute 50%

    // Get combined defensive strength (defenders + goalkeeper)
    const defenders = defendingTeam.players.defence || [];
    const goalkeeper = defendingTeam.players.goalkeeper?.[0] || { skill: 50 }; // Fallback if no GK

    const defensiveStrength = defenders.reduce((sum, p) => sum + p.skill, 0) +
        (goalkeeper.skill * 2); // Goalkeeper counts double for shots

    // Add randomness to both sides
    const finalAttackingStrength = attackingStrength * (0.8 + Math.random() * 0.4); // 80-120%
    const finalDefensiveStrength = defensiveStrength * (0.8 + Math.random() * 0.4); // 80-120%

    // Calculate goal probability based on strength difference
    const strengthDifference = finalAttackingStrength - finalDefensiveStrength;
    const baseGoalChance = 0.15; // 15% base chance
    const goalChance = Math.max(0.05, Math.min(0.8, baseGoalChance + (strengthDifference / 1000))); // 5-80% range

    if (Math.random() < goalChance) {
        // Goal!
        if (matchState.possession === 'home') {
            matchState.homeScore++;
        } else {
            matchState.awayScore++;
        }

        matchState.addEvent({
            type: 'goal',
            player: shooter,
            minute: matchState.minute,
            description: `⚽ GOAL! ${shooter.name} scores!`
        });

        // Reset to center circle
        matchState.ballZone = FIELD_ZONES.MID_THIRD;
        matchState.switchPossession();
        matchState.possessionType = POSSESSION_TYPES.OPEN_PLAY;

    } else {
        // Save or miss
        if (Math.random() < 0.7) {
            // Goalkeeper save
            matchState.addEvent({
                type: 'save',
                player: goalkeeper,
                shooter: shooter,
                minute: matchState.minute,
                description: `${goalkeeper.name || 'Goalkeeper'} makes a save from ${shooter.name}'s shot`
            });

            // Goalkeeper has the ball
            matchState.switchPossession();
            matchState.ballZone = FIELD_ZONES.DEF_THIRD;
            matchState.possessionType = POSSESSION_TYPES.GOAL_KICK;

        } else {
            // Shot wide/over or blocked
            if (Math.random() < 0.15) { // 15% chance shot is blocked and goes for corner
                matchState.addEvent({
                    type: 'shot',
                    subType: 'blocked',
                    player: shooter,
                    minute: matchState.minute,
                    description: `${shooter.name}'s shot is blocked`
                });

                matchState.possessionType = POSSESSION_TYPES.CORNER;
                // Keep possession with attacking team for corner
            } else {
                matchState.addEvent({
                    type: 'shot',
                    subType: 'miss',
                    player: shooter,
                    minute: matchState.minute,
                    description: `${shooter.name}'s shot goes wide`
                });

                matchState.switchPossession();
                matchState.ballZone = FIELD_ZONES.DEF_THIRD;
                matchState.possessionType = POSSESSION_TYPES.GOAL_KICK;
            }
        }
    }
}

function simulateCross(matchState, crosser) {
    const defender = selectDefender(matchState.getDefendingTeam());

    if (Math.random() < 0.4) {
        // Cross completed
        const receiver = selectAttacker(matchState.getPossessingTeam());
        matchState.addEvent({
            type: 'cross',
            success: true,
            player: crosser,
            receiver: receiver,
            minute: matchState.minute
        });

        // Could lead to shot or header
        if (Math.random() < 0.6) {
            simulateShot(matchState, receiver);
        }
    } else {
        // Cross cleared/intercepted
        matchState.addEvent({
            type: 'clearance',
            player: defender,
            minute: matchState.minute
        });

        matchState.switchPossession();
        matchState.ballZone = FIELD_ZONES.MID_THIRD;
    }
}

function simulateCorner(matchState) {
    const cornerTaker = selectMidfielder(matchState.getPossessingTeam());
    const defender = selectDefender(matchState.getDefendingTeam());

    matchState.addEvent({
        type: 'corner',
        player: cornerTaker,
        minute: matchState.minute
    });

    if (Math.random() < 0.3) {
        // Corner leads to shot
        const receiver = selectAttacker(matchState.getPossessingTeam());
        matchState.addEvent({
            type: 'header',
            player: receiver,
            minute: matchState.minute,
        });

        matchState.possessionType = POSSESSION_TYPES.OPEN_PLAY;
        simulateShot(matchState, receiver);
    } else {
        // Corner cleared
        matchState.addEvent({
            type: 'clearance',
            player: defender,
            minute: matchState.minute
        });

        matchState.switchPossession();
        matchState.ballZone = FIELD_ZONES.MID_THIRD;
        matchState.possessionType = POSSESSION_TYPES.OPEN_PLAY;
    }
}

function simulateGoalKick(matchState) {
    const goalkeeper = selectGoalkeeper(matchState.getPossessingTeam());

    matchState.addEvent({
        type: 'goal_kick',
        player: goalkeeper,
        minute: matchState.minute,
    });

    if (Math.random() < 0.6) {
        // Long kick up field
        matchState.ballZone = FIELD_ZONES.ATT_THIRD;
    } else {
        // Short kick to defense
        matchState.ballZone = FIELD_ZONES.DEF_THIRD;
    }

    matchState.possessionType = POSSESSION_TYPES.OPEN_PLAY;
}

// Utility function for weighted random selection
function weightedRandomSelect(items) {
    const totalWeight = items.reduce((sum, item) => sum + item.weight, 0);
    let random = Math.random() * totalWeight;

    for (const item of items) {
        random -= item.weight;
        if (random <= 0) {
            return item.action;
        }
    }
    return items[items.length - 1].action;
}

// Helper function to check if a foul should result in a card
function checkForCard(matchState, player) {
    if (matchState.redCardedPlayers.has(player.id)) return null;

    const cards = matchState.playerCards.get(player.id) || { yellows: 0, red: false };

    let prob = matchState.ballZone === FIELD_ZONES.ATT_THIRD ? 0.25 : 0.15; // 25% ATT_THIRD else 15%

    if (Math.random() < prob) {
        let cardType;
        if (Math.random() < 0.08 || cards.yellows > 0) {
            cardType = 'red';
        } else {
            cardType = 'yellow';
        }

        if (cardType === 'red') {
            cards.red = true;
            matchState.redCardedPlayers.add(player.id);
        } else {
            cards.yellows = 1;
        }

        matchState.playerCards.set(player.id, cards);
        return cardType;
    }

    return null;
}

// Helper function to check if a tackle should result in injury
function checkForInjury(player) {
    let probability = 0.008;
    if (player.fitness < 75) probability *= 1.5;

    if (Math.random() < probability) {
        const random = Math.random();
        let injuryType;

        if (random < 0.63) {
            injuryType = 'Small bruise';      // 63%
        } else if (random < 0.88) {
            injuryType = 'Muscle strain';     // 25%
        } else if (random < 0.98) {
            injuryType = 'Ankle sprain';      // 10%
        } else {
            injuryType = 'Knee injury';       // 2%
        }

        return injuryType;
    }
    return null;
}

// Calculate possession percentages after match simulation
function calculatePossession(events, homeTeamId, awayTeamId) {
    let homePossessionCount = 0;
    let awayPossessionCount = 0;

    events.forEach(event => {
        if (event.possession === 'home') {
            homePossessionCount++;
        } else if (event.possession === 'away') {
            awayPossessionCount++;
        }
    });

    const totalEvents = homePossessionCount + awayPossessionCount;
    if (totalEvents === 0) return { home: 50, away: 50 };

    const homePossession = Math.round((homePossessionCount / totalEvents) * 100);
    const awayPossession = 100 - homePossession;

    return { home: homePossession, away: awayPossession };
}

// Main match generation function
function generateMatchResults(homeTeamStats, awayTeamStats, homeTeamData, awayTeamData) {
    const matchState = new MatchState(
        { stats: homeTeamStats, players: homeTeamData },
        { stats: awayTeamStats, players: awayTeamData }
    );

    // Simulate 90 minutes
    for (let minute = 1; minute <= 90; minute++) {
        matchState.minute = minute;

        // Multiple actions per minute
        const actionsPerMinute = 1 + Math.floor(Math.random() * 3);

        for (let action = 0; action < actionsPerMinute; action++) {
            simulatePossession(matchState);
        }
    }

    // Extra time
    const extraMinutes = Math.floor(Math.random() * (MAX_EXTRA_MINUTES + 1));
    for (let i = 1; i <= extraMinutes; i++) {
        matchState.minute = 90 + i;
        simulatePossession(matchState);
    }

    return matchState.events;
}