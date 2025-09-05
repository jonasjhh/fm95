class GameEngine {
    constructor() {
    }

    // Generate season fixtures for a single division
    generateFixtures(divisionTeams, playerTeamId) {
        const count = divisionTeams ? divisionTeams.length : 0;

        if (!divisionTeams || count === 0 || count % 2 !== 0) {
            console.warn(`Invalid number of teams (${count}) - fixture generation failed`);
            return [];
        }

        const fixtures = [];
        const teams = [...divisionTeams];
        const numTeams = teams.length;
        let matchNumber = 1;

        // Berger table algorithm: fix last team, rotate others
        const fixed = teams[numTeams - 1];
        const rotating = teams.slice(0, numTeams - 1);
        const firstHalfRounds = numTeams - 1;

        // Generate first half of the season
        for (let r = 0; r < firstHalfRounds; r++) {
            const roundMatches = [];

            // Fixed team match
            roundMatches.push([rotating[r], fixed]);

            // Remaining pairings
            for (let i = 1; i < numTeams / 2; i++) {
                const home = rotating[(r + i) % (numTeams - 1)];
                const away = rotating[(r + numTeams - 1 - i) % (numTeams - 1)];
                roundMatches.push([home, away]);
            }

            // Alternate home/away to balance
            if (r % 2 === 1) roundMatches.forEach(match => match.reverse());

            // Push fixtures
            roundMatches.forEach(([homeTeam, awayTeam]) => {
                fixtures.push({
                    matchNumber: matchNumber++,
                    round: r + 1,
                    home: homeTeam.id,
                    away: awayTeam.id,
                    homeTeam: homeTeam.name,
                    awayTeam: awayTeam.name,
                    played: false,
                    homeScore: null,
                    awayScore: null,
                    isPlayerMatch: homeTeam.id === playerTeamId || awayTeam.id === playerTeamId
                });
            });
        }

        // Generate second half (reverse home/away)
        const firstHalfLength = fixtures.length;
        for (let i = 0; i < firstHalfLength; i++) {
            const f = fixtures[i];
            fixtures.push({
                matchNumber: matchNumber++,
                round: f.round + firstHalfRounds,
                home: f.away,
                away: f.home,
                homeTeam: f.awayTeam,
                awayTeam: f.homeTeam,
                played: false,
                homeScore: null,
                awayScore: null,
                isPlayerMatch: f.isPlayerMatch
            });
        }

        return fixtures.sort((a, b) => a.matchNumber - b.matchNumber);
    }


    // Generate fixtures for ALL divisions
    generateAllDivisionFixtures() {
        const allFixtures = {};
        const teamsData = gameRepository.getTeamsData();
        const session = gameRepository.getGameSession();

        Object.keys(teamsData).forEach(divisionId => {
            const divisionTeams = teamsData[divisionId].teams;
            const playerTeamId = parseInt(divisionId) === session.currentDivision ? session.selectedTeamId : null;

            allFixtures[divisionId] = this.generateFixtures(divisionTeams, playerTeamId);
            console.log(`Generated ${allFixtures[divisionId].length} fixtures for Division ${divisionId}`);
        });

        return allFixtures;
    }

    // Initialize league tables for ALL divisions
    initializeAllLeagueTables() {
        const allTables = {};
        const teamsData = gameRepository.getTeamsData();

        Object.keys(teamsData).forEach(divisionId => {
            const divisionTeams = teamsData[divisionId].teams;
            allTables[divisionId] = this.initializeLeagueTable(divisionTeams);
            console.log(`Initialized league table for Division ${divisionId} with ${divisionTeams.length} teams`);
        });

        return allTables;
    }

    // Initialize single league table
    initializeLeagueTable(divisionTeams) {
        return divisionTeams.map((team, index) => ({
            position: index + 1,
            teamId: team.id,
            teamName: team.name,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            goalDifference: 0,
            points: 0
        }));
    }

    // Simulate AI matches for ALL divisions for a given round
    simulateAIMatches(round) {
        const allFixtures = gameRepository.getState('allFixtures');
        const session = gameRepository.getGameSession();

        Object.keys(allFixtures).forEach(divisionId => {
            const fixtures = allFixtures[divisionId];
            const currentRoundFixtures = fixtures.filter(f => f.round === round && !f.played);

            // For player's division, skip the player's match
            const fixturesToSimulate = parseInt(divisionId) === session.currentDivision
                ? currentRoundFixtures.filter(f => !f.isPlayerMatch)
                : currentRoundFixtures;

            fixturesToSimulate.forEach(fixture => {
                // Use realistic simulation instead of random
                const result = this.simulateRealisticMatch(fixture.home, fixture.away, divisionId);

                // Update fixture
                fixture.played = true;
                fixture.homeScore = result.homeScore;
                fixture.awayScore = result.awayScore;

                // Update league table for this division
                this.updateLeagueTableFromResultByDivision(divisionId, fixture.home, fixture.away, result.homeScore, result.awayScore);
            });
        });
    }

    // Replace the entire selectAIStartingEleven method with this:
    selectAIStartingEleven(teamId, divisionId) {
        const team = gameRepository.getTeam(teamId, divisionId);
        if (!team || !team.players) {
            return null;
        }

        // Get team's preferred formation (assign if not set)
        let preferredFormation = gameRepository.getTeamPreferredFormation(teamId);
        if (!preferredFormation) {
            // Initialize formations for the division if not done yet
            gameRepository.initializeDivisionFormations(divisionId);
            preferredFormation = gameRepository.getTeamPreferredFormation(teamId);
        }

        const formation = AI_FORMATIONS[preferredFormation];
        if (!formation) {
            console.warn(`Invalid formation ${preferredFormation} for team ${team.name}, using 4-4-2`);
            return this.selectPlayersForFormation(team.players, AI_FORMATIONS['4-4-2']);
        }

        return this.selectPlayersForFormation(team.players, formation);
    }

    selectPlayersForFormation(players, formation) {
        const startingEleven = [];

        // Sort all players by skill (best first)
        const sortedPlayers = [...players].sort((a, b) => b.skill - a.skill);

        // Separate by position
        const byPosition = {
            GK: sortedPlayers.filter(p => p.position === 'GK'),
            DEF: sortedPlayers.filter(p => p.position === 'DEF'),
            MID: sortedPlayers.filter(p => p.position === 'MID'),
            ATK: sortedPlayers.filter(p => p.position === 'ATK')
        };

        // Select 1 goalkeeper (best available)
        if (byPosition.GK.length > 0) {
            startingEleven.push(byPosition.GK[0]);
        } else {
            // Emergency: use best outfield player as GK
            startingEleven.push(sortedPlayers[0]);
        }

        // Select defenders (best available up to formation requirement)
        const selectedDef = byPosition.DEF.slice(0, formation.def);
        startingEleven.push(...selectedDef);

        // Select midfielders
        const selectedMid = byPosition.MID.slice(0, formation.mid);
        startingEleven.push(...selectedMid);

        // Select attackers
        const selectedAtt = byPosition.ATK.slice(0, formation.att);
        startingEleven.push(...selectedAtt);

        // Fill remaining slots with best available players if needed
        const remaining = 11 - startingEleven.length;
        if (remaining > 0) {
            const unusedPlayers = sortedPlayers.filter(p => !startingEleven.includes(p));
            startingEleven.push(...unusedPlayers.slice(0, remaining));
        }

        return startingEleven.slice(0, 11);
    }

    // Calculate formation advantage for AI vs AI matches
    calculateFormationAdvantage(homeTeamId, awayTeamId) {
        const homeFormation = gameRepository.getTeamPreferredFormation(homeTeamId);
        const awayFormation = gameRepository.getTeamPreferredFormation(awayTeamId);
        if (!homeFormation || !awayFormation) return 0;

        const counters = FORMATION_COUNTERS[homeFormation];
        if (!counters) return 0;

        if (counters.strong_against.includes(awayFormation)) {
            return counters.modifier ?? 3; // Use modifier, fallback to 3
        } else if (counters.weak_against.includes(awayFormation)) {
            return -(counters.modifier ?? 3); // Negative modifier, fallback to -3
        } else {
            return 0; // No advantage
        }
    }


    // Calculate team strength based on best starting XI
    calculateTeamStrength(teamId, divisionId) {
        const startingEleven = this.selectAIStartingEleven(teamId, divisionId);

        if (!startingEleven || startingEleven.length === 0) {
            return 50; // Default strength
        }

        // Calculate average skill of starting XI
        const averageSkill = startingEleven.reduce((sum, player) => sum + player.skill, 0) / startingEleven.length;

        // Convert to team strength (30-90 range based on skill levels)
        return Math.max(30, Math.min(90, averageSkill + 20));
    }

    // Get cached team strengths for division
    getDivisionTeamStrengths(divisionId) {
        const cacheKey = `teamStrengths_${divisionId}`;
        let strengths = gameRepository.getState(cacheKey);

        if (!strengths) {
            strengths = {};
            const teams = gameRepository.getDivisionTeams(divisionId);
            teams.forEach(team => {
                strengths[team.id] = this.calculateTeamStrength(team.id, divisionId);
            });
            gameRepository.updateGameState(cacheKey, strengths);
        }

        return strengths;
    }

    // Simulate realistic match between two teams using their selected XIs
    simulateRealisticMatch(homeTeamId, awayTeamId, divisionId) {
        const homeXI = this.selectAIStartingEleven(homeTeamId, divisionId);
        const awayXI = this.selectAIStartingEleven(awayTeamId, divisionId);

        if (!homeXI || !awayXI) {
            // Fallback to random if team selection fails
            return {
                homeScore: Math.floor(Math.random() * 4),
                awayScore: Math.floor(Math.random() * 4)
            };
        }

        // Calculate team strengths from selected players
        const homeStrength = homeXI.reduce((sum, p) => sum + p.skill, 0) / homeXI.length;
        const awayStrength = awayXI.reduce((sum, p) => sum + p.skill, 0) / awayXI.length;

        const formationAdvantage = this.calculateFormationAdvantage(homeTeamId, awayTeamId, divisionId, divisionId);

        // Home advantage (+5 skill points)
        const adjustedHomeStrength = homeStrength + 5 + formationAdvantage;

        // Calculate expected goals based on team strength
        // Skill range 10-90, so normalize to 0.1-0.9 for goal calculation
        const homeAttack = Math.max(0.1, Math.min(0.9, adjustedHomeStrength / 100));
        const awayAttack = Math.max(0.1, Math.min(0.9, awayStrength / 100));

        // Base goals with some randomness
        let homeGoals = Math.floor(homeAttack * 4 + Math.random() * 2);
        let awayGoals = Math.floor(awayAttack * 4 + Math.random() * 2);

        // Ensure minimum 0 goals
        homeGoals = Math.max(0, homeGoals);
        awayGoals = Math.max(0, awayGoals);

        // Cap at reasonable maximum
        homeGoals = Math.min(6, homeGoals);
        awayGoals = Math.min(6, awayGoals);

        return { homeScore: homeGoals, awayScore: awayGoals };
    }

    // Update league table based on match result (player's division)
    updateLeagueTableFromResult(homeTeamId, awayTeamId, homeScore, awayScore) {
        const session = gameRepository.getGameSession();
        this.updateLeagueTableFromResultByDivision(session.currentDivision, homeTeamId, awayTeamId, homeScore, awayScore);
    }

    // Update league table for a specific division
    updateLeagueTableFromResultByDivision(divisionId, homeTeamId, awayTeamId, homeScore, awayScore) {
        const allTables = gameRepository.getState('allLeagueTables');
        const leagueTable = allTables[divisionId];

        if (!Array.isArray(leagueTable)) return;

        const homeTeam = leagueTable.find(team => team.teamId === homeTeamId);
        const awayTeam = leagueTable.find(team => team.teamId === awayTeamId);

        if (!homeTeam || !awayTeam) return;

        // Update stats for both teams
        [homeTeam, awayTeam].forEach(team => {
            team.played += 1;
            if (team === homeTeam) {
                team.goalsFor += homeScore;
                team.goalsAgainst += awayScore;
                if (homeScore > awayScore) {
                    team.won += 1;
                    team.points += 3;
                } else if (homeScore === awayScore) {
                    team.drawn += 1;
                    team.points += 1;
                } else {
                    team.lost += 1;
                }
            } else {
                team.goalsFor += awayScore;
                team.goalsAgainst += homeScore;
                if (awayScore > homeScore) {
                    team.won += 1;
                    team.points += 3;
                } else if (awayScore === homeScore) {
                    team.drawn += 1;
                    team.points += 1;
                } else {
                    team.lost += 1;
                }
            }
            team.goalDifference = team.goalsFor - team.goalsAgainst;
        });

        // Resort the table for this division
        this.sortLeagueTableByDivision(divisionId);
    }

    // Sort league table for a specific division
    sortLeagueTableByDivision(divisionId) {
        const allTables = gameRepository.getState('allLeagueTables');
        const leagueTable = allTables[divisionId];

        if (Array.isArray(leagueTable)) {
            leagueTable.sort((a, b) => {
                if (b.points !== a.points) return b.points - a.points;
                if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
                return b.goalsFor - a.goalsFor;
            });

            // Update positions
            leagueTable.forEach((team, index) => {
                team.position = index + 1;
            });
        }
    }

    // Get season statistics
    getSeasonStats(divisionId = null) {
        const targetDivision = divisionId || gameRepository.getGameSession().currentDivision;
        const fixtures = gameRepository.getDivisionFixtures(targetDivision);
        const playedFixtures = fixtures.filter(f => f.played);

        return {
            totalFixtures: fixtures.length,
            playedFixtures: playedFixtures.length,
            remainingFixtures: fixtures.length - playedFixtures.length,
            completionPercentage: Math.round((playedFixtures.length / fixtures.length) * 100),
            currentRound: playedFixtures.length > 0 ? Math.max(...playedFixtures.map(f => f.round)) : 0
        };
    }

    // Check if season is complete
    isSeasonComplete(divisionId = null) {
        const targetDivision = divisionId || gameRepository.getGameSession().currentDivision;
        const fixtures = gameRepository.getDivisionFixtures(targetDivision);
        return fixtures.every(f => f.played);
    }

    // Get promotion/relegation info
    getPromotionRelegationInfo(divisionId) {
        const leagueTable = gameRepository.getDivisionLeagueTable(divisionId);
        if (!Array.isArray(leagueTable) || leagueTable.length === 0) return null;

        const teamsData = gameRepository.getTeamsData();
        const allDivisions = Object.keys(teamsData).map(d => parseInt(d)).sort((a, b) => a - b);
        const division = parseInt(divisionId);

        let promotionSpots = 0;
        let relegationSpots = 0;

        // Flexible promotion/relegation rules based on division position
        const isFirstDivision = division === Math.min(...allDivisions);
        const isLastDivision = division === Math.max(...allDivisions);

        if (isFirstDivision) {
            // First division rules: No promotion, 2 relegations
            promotionSpots = 0;
            relegationSpots = allDivisions.length > 1 ? 2 : 0;
        } else if (isLastDivision) {
            // Last division rules: 2 promotions, no relegation
            promotionSpots = 2;
            relegationSpots = 0;
        } else {
            // Middle division rules: 2 promotions, 2 relegations
            promotionSpots = 2;
            relegationSpots = 2;
        }

        return {
            promotion: promotionSpots > 0 ? leagueTable.slice(0, promotionSpots) : [],
            relegation: relegationSpots > 0 ? leagueTable.slice(-relegationSpots) : [],
            safe: leagueTable.slice(promotionSpots, relegationSpots > 0 ? -relegationSpots : leagueTable.length),
            promotionSpots,
            relegationSpots,
            isFirstDivision,
            isLastDivision
        };
    }

    // Process end of season - handle promotion and relegation
    processEndOfSeason() {
        const session = gameRepository.getGameSession();
        const teamsData = gameRepository.getTeamsData();
        const promotionRelegationData = {};

        // Collect promotion/relegation data for all divisions
        Object.keys(teamsData).forEach(divisionId => {
            promotionRelegationData[divisionId] = this.getPromotionRelegationInfo(divisionId);
        });

        // Apply team movements
        this.applyPromotionRelegation(promotionRelegationData);

        // Check if player was promoted/relegated and update their division
        const playerPromotionResult = this.checkPlayerPromotionRelegation(promotionRelegationData);

        return {
            promotionRelegationData,
            playerResult: playerPromotionResult
        };
    }

    // Apply promotion and relegation changes to team data
    applyPromotionRelegation(promotionRelegationData) {
        const teamsData = gameRepository.getTeamsData();
        const allDivisions = Object.keys(teamsData).map(d => parseInt(d)).sort((a, b) => a - b);

        // Process each division
        allDivisions.forEach(divisionId => {
            const divisionData = promotionRelegationData[divisionId];
            if (!divisionData) return;

            // Handle promotions (move to division above)
            if (divisionData.promotion.length > 0 && !divisionData.isFirstDivision) {
                const targetDivision = divisionId - 1;
                divisionData.promotion.forEach(team => {
                    this.moveTeamToDivision(team.teamId, divisionId, targetDivision);
                });
            }

            // Handle relegations (move to division below)
            if (divisionData.relegation.length > 0 && !divisionData.isLastDivision) {
                const targetDivision = divisionId + 1;
                divisionData.relegation.forEach(team => {
                    this.moveTeamToDivision(team.teamId, divisionId, targetDivision);
                });
            }
        });
    }

    // Move a team from one division to another
    moveTeamToDivision(teamId, fromDivision, toDivision) {
        const teamsData = gameRepository.getTeamsData();
        const fromDivisionTeams = teamsData[fromDivision].teams;
        const toDivisionTeams = teamsData[toDivision].teams;

        // Find the team in the source division
        const teamIndex = fromDivisionTeams.findIndex(team => team.id === teamId);
        if (teamIndex === -1) return false;

        // Remove team from source division
        const team = fromDivisionTeams.splice(teamIndex, 1)[0];

        // Add team to target division
        toDivisionTeams.push(team);

        console.log(`Moved ${team.name} from Division ${fromDivision} to Division ${toDivision}`);
        return true;
    }

    // Check if the player's team was promoted or relegated
    checkPlayerPromotionRelegation(promotionRelegationData) {
        const session = gameRepository.getGameSession();
        const playerTeamId = session.selectedTeamId;
        const playerDivision = session.currentDivision;

        const divisionData = promotionRelegationData[playerDivision];
        if (!divisionData) return { result: 'stayed', newDivision: playerDivision };

        // Check if player was promoted
        const wasPromoted = divisionData.promotion.some(team => team.teamId === playerTeamId);
        if (wasPromoted) {
            const newDivision = playerDivision - 1; // Move up
            gameRepository.updateGameState('currentDivision', newDivision);
            return { result: 'promoted', newDivision, oldDivision: playerDivision };
        }

        // Check if player was relegated
        const wasRelegated = divisionData.relegation.some(team => team.teamId === playerTeamId);
        if (wasRelegated) {
            const newDivision = playerDivision + 1; // Move down
            gameRepository.updateGameState('currentDivision', newDivision);
            return { result: 'relegated', newDivision, oldDivision: playerDivision };
        }

        return { result: 'stayed', newDivision: playerDivision };
    }

    resetTeamStats(team) {
        team.stats = {
            played: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            points: 0
        };
    }

    resetAllTeamStats() {
        const teamsData = gameRepository.getTeamsData();
        Object.keys(teamsData).forEach(divisionId => {
            teamsData[divisionId].teams.forEach(team => {
                this.resetTeamStats(team);
            });
        });
    }

    // Start new season
    startNewSeason() {
        const session = gameRepository.getGameSession();

        // Increment season
        const newSeason = session.currentSeason + 1;
        gameRepository.updateGameState('currentSeason', newSeason);
        gameRepository.updateGameState('currentMatch', 1);

        // Reset all team stats for new season
        this.resetAllTeamStats();

        // Generate new fixtures for all divisions
        const allFixtures = this.generateAllDivisionFixtures();
        gameRepository.setAllFixtures(allFixtures);

        const teamsData = gameRepository.getTeamsData();
        Object.keys(teamsData).forEach(divisionId => {
            gameRepository.initializeDivisionFormations(parseInt(divisionId));
        });

        // Initialize new league tables for all divisions
        const allLeagueTables = this.initializeAllLeagueTables();
        gameRepository.setAllLeagueTables(allLeagueTables);

        // Set current viewing division to player's division (in case they moved)
        gameRepository.setCurrentViewingDivision(session.currentDivision);

        // Rest all players to full fitness for new season
        this.restAllPlayersForNewSeason();

        squadManager.markPlayersForRetirement();

        // Clear team strength cache for new season
        Object.keys(teamsData).forEach(divisionId => {
            gameRepository.updateGameState(`teamStrengths_${divisionId}`, null);
        });

        console.log(`Started new season: ${newSeason}/${(newSeason + 1).toString().slice(-2)}`);
    }

    // Browse to specific season
    browseToSeason(season) {
        // Emit season browsing request
        eventBus.emit('season_browse_requested', {
            targetSeason: season
        });
    }

    browsePreviousSeason() {
        const availableSeasons = gameRepository.getAvailableSeasons();
        const currentViewing = gameRepository.getViewingSeason();
        const currentIndex = availableSeasons.indexOf(currentViewing);

        if (currentIndex < availableSeasons.length - 1) {
            const previousSeason = availableSeasons[currentIndex + 1];
            this.browseToSeason(previousSeason);
        } else {
            // Handle error internally - no previous season available
            Utils.showToast('No earlier season available', 'info');
        }
    }

    browseNextSeason() {
        const availableSeasons = gameRepository.getAvailableSeasons();
        const currentViewing = gameRepository.getViewingSeason();
        const currentIndex = availableSeasons.indexOf(currentViewing);

        if (currentIndex > 0) {
            const nextSeason = availableSeasons[currentIndex - 1];
            this.browseToSeason(nextSeason);
        } else {
            // Handle error internally - already at current season
            Utils.showToast('Already viewing current season', 'info');
        }
    }

    // Rest all players for new season
    restAllPlayersForNewSeason() {
        const squad = gameRepository.getSquad();
        squad.forEach((player, index) => {
            gameRepository.updatePlayerFitness(index, 95 + Math.floor(Math.random() * 6)); // 95-100% fitness
        });
    }

    // Handle fixture update - update league table and simulate AI matches
    handleFixtureUpdated(fixtureData) {
        const { fixture, homeScore, awayScore } = fixtureData;

        try {
            // Update league table for player's match
            this.updateLeagueTableFromResult(fixture.home, fixture.away, homeScore, awayScore);

            // Simulate other matches in the same round
            this.simulateAIMatches(fixture.round);

            // Emit events with complete round data
            eventBus.emit('league_table_changed', {
                round: fixture.round,
                division: gameRepository.getGameSession().currentDivision
            });

            // Emit fixtures changed event so UI can refresh fixture displays
            eventBus.emit('fixtures_changed', {
                round: fixture.round,
                division: gameRepository.getGameSession().currentDivision
            });

        } catch (error) {
            console.error('League table update failed:', error);
        }
    }

    // Initialize event listeners for game engine
    initializeEventListeners() {
        eventBus.on('fixture_updated', (data) => this.handleFixtureUpdated(data));
    }
}

const AI_FORMATIONS = {
    '4-4-2': { def: 4, mid: 4, att: 2, style: 'balanced' },
    '4-3-3': { def: 4, mid: 3, att: 3, style: 'attacking' },
    '4-5-1': { def: 4, mid: 5, att: 1, style: 'defensive' },
    '3-5-2': { def: 3, mid: 5, att: 2, style: 'wing_play' },
    '5-3-2': { def: 5, mid: 3, att: 2, style: 'very_defensive' }
};

// Formation counter system (only affects AI vs AI matches)
const FORMATION_COUNTERS = {
    '4-4-2': {
        strong_against: ['4-5-1', '3-5-2'],    // 4-4-2 counters defensive formations
        weak_against: ['4-3-3'],               // 4-4-2 struggles against 4-3-3
        modifier: 3                            // No modifier against itself or 5-3-2
    },
    '4-3-3': {
        strong_against: ['4-4-2', '5-3-2'],    // 4-3-3 counters balanced and very defensive
        weak_against: ['4-5-1'],               // 4-3-3 struggles against packed midfield
        modifier: 4
    },
    '4-5-1': {
        strong_against: ['4-3-3', '3-5-2'],    // Packed midfield counters attacking play
        weak_against: ['4-4-2'],               // Can be broken down by balanced approach
        modifier: 2
    },
    '3-5-2': {
        strong_against: ['5-3-2'],             // Wing play beats very defensive
        weak_against: ['4-4-2', '4-5-1'],      // Vulnerable to central dominance
        modifier: 3
    },
    '5-3-2': {
        strong_against: [],                    // Very defensive - no strong advantages
        weak_against: ['4-3-3', '3-5-2'],     // Beaten by attacking play and wing play
        modifier: 1
    }
};

// Create global instance
const gameEngine = new GameEngine();