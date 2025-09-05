// State Repository - Simplified with single source of truth
class GameStateRepository {
    constructor() {
        this.state = {
            // Game session state
            currentTeam: null,
            currentDivision: 1,
            currentSeason: 1994,
            currentMatch: 1,
            budget: 0, // Will be set based on division
            selectedTeamId: null,
            seasonHistory: [], // Array to store completed seasons
            currentViewingSeason: null, // Track which season we're viewing

            // Facilities
            facilities: {
                medical: 1,
                training: 1,
                academy: 1
            },
            stadiumCapacity: 5000,

            // Game data
            squad: [],
            transferList: [],
            moneySpent: 0,
            seasonHistory: [],
            currentViewingSeason: null,

            // Multi-division data
            allFixtures: {},
            allLeagueTables: {},
            currentViewingDivision: 1,

            // Editor state
            editorSelectedTeamId: null,
            editorSelectedDivision: null,

            // Teams data - single source of truth
            teamsData: {}
        };

        this.initialize();
    }

    // Initialize state
    initialize() {
        this.resetTeamsData();
    }

    // Add this method to GameStateRepository
    populateEmptyTeams(playerDivision = null) {
        // Check if squadManager is available
        if (typeof squadManager === 'undefined') {
            console.warn('Squad manager not ready, retrying in 100ms...');
            setTimeout(() => this.populateEmptyTeams(), 100);
            return;
        }

        Object.keys(this.state.teamsData).forEach(divNum => {
            this.state.teamsData[divNum].teams.forEach(team => {
                const divisionNumber = parseInt(divNum);
                if (!team.players || team.players.length === 0) {
                    team.players = squadManager.generateSquad(divisionNumber);
                } else {
                    team.players = team.players.map(player => squadManager.enhancePlayer(player, divisionNumber));
                }
            });
        });
    }

    resetTeamsData() {
        this.state.teamsData = this.loadInitialTeamsData();
        console.log('Loaded initial teams data');
    }

    // Load initial teams data from DIVISIONS (deep copy to avoid modifying original)
    loadInitialTeamsData() {
        const teamsData = {};
        Object.keys(DIVISIONS).forEach(divNum => {
            teamsData[divNum] = {
                name: DIVISIONS[divNum].name,
                teams: DIVISIONS[divNum].teams.map(team => {
                    // Deep copy existing players or empty array
                    const players = team.players ? JSON.parse(JSON.stringify(team.players)) : [];

                    return {
                        ...team,
                        players: players,
                        stats: {
                            played: 0,
                            wins: 0,
                            draws: 0,
                            losses: 0,
                            goalsFor: 0,
                            goalsAgainst: 0,
                            points: 0
                        }
                    };
                })
            };
        });
        return teamsData;
    }

    // CRUD Operations for Game State

    // Create/Update game session
    setGameSession(data) {
        Object.keys(data).forEach(key => {
            if (this.state.hasOwnProperty(key)) {
                this.state[key] = data[key];
            }
        });
    }

    // Get current game session
    getGameSession() {
        return {
            currentTeam: this.state.currentTeam,
            currentDivision: this.state.currentDivision,
            currentSeason: this.state.currentSeason,
            currentMatch: this.state.currentMatch,
            budget: this.state.budget,
            selectedTeamId: this.state.selectedTeamId
        };
    }

    // Update specific game state property
    updateGameState(key, value) {
        if (this.state.hasOwnProperty(key)) {
            this.state[key] = value;
        }
    }

    // Get specific state property
    getState(key) {
        return this.state[key];
    }

    // CRUD Operations for Teams Data

    // Get all teams data (single source of truth)
    getTeamsData() {
        return this.state.teamsData;
    }

    // Get teams for specific division
    getDivisionTeams(divisionId) {
        return this.state.teamsData[divisionId]?.teams || [];
    }

    // Get specific team by ID and division
    getTeam(teamId, divisionId) {
        const teams = this.getDivisionTeams(divisionId);
        return teams.find(team => team.id === teamId);
    }

    // Update team data
    updateTeam(teamId, divisionId, updates) {
        const team = this.getTeam(teamId, divisionId);
        if (team) {
            Object.assign(team, updates);
            return team;
        }
        return null;
    }

    // Update team name
    updateTeamName(teamId, divisionId, newName) {
        return this.updateTeam(teamId, divisionId, { name: newName });
    }

    // Set preferred formation for a team (called once per season)
    setTeamPreferredFormation(teamId, formation) {
        const key = `formation_${teamId}`;
        this.state[key] = formation;
    }

    // Get team's preferred formation
    getTeamPreferredFormation(teamId) {
        const key = `formation_${teamId}`;
        return this.state[key] || null; // null means not assigned yet
    }

    // Initialize preferred formations for all teams in a division
    initializeDivisionFormations(divisionId) {
        const teams = this.getDivisionTeams(divisionId);

        teams.forEach(team => {
            // Skip if team already has a formation assigned this season
            if (this.getTeamPreferredFormation(team.id)) {
                return;
            }

            // Assign formation based on team strength relative to division
            const formation = this.selectTeamFormationByStrength(team, divisionId);
            this.setTeamPreferredFormation(team.id, formation);
        });
    }

    selectTeamFormationByStrength(team, divisionId) {
        // Calculate team's average skill
        const teamAvgSkill = team.players.reduce((sum, p) => sum + p.skill, 0) / team.players.length;

        // Calculate division median for comparison
        const divisionTeams = this.getDivisionTeams(divisionId);
        const allDivisionSkills = [];

        divisionTeams.forEach(divTeam => {
            divTeam.players.forEach(player => {
                allDivisionSkills.push(player.skill);
            });
        });

        // Calculate median
        allDivisionSkills.sort((a, b) => a - b);
        const medianIndex = Math.floor(allDivisionSkills.length / 2);
        const divisionMedian = allDivisionSkills.length % 2 === 0
            ? (allDivisionSkills[medianIndex - 1] + allDivisionSkills[medianIndex]) / 2
            : allDivisionSkills[medianIndex];

        const skillGapFromMedian = teamAvgSkill - divisionMedian;

        // Formation selection based on relative strength (16 teams = top 3-4 vs bottom 3-4)
        let selectedFormation;

        if (skillGapFromMedian > 4) {
            // Top tier teams: prefer attacking formations
            selectedFormation = Math.random() < 0.6 ? '4-3-3' : '4-4-2';
        } else if (skillGapFromMedian > 2) {
            // Above average teams: mix of attacking and balanced
            const options = ['4-3-3', '4-4-2', '3-5-2'];
            selectedFormation = options[Math.floor(Math.random() * options.length)];
        } else if (skillGapFromMedian < -4) {
            // Bottom tier teams: prefer very defensive formations
            selectedFormation = Math.random() < 0.6 ? '5-3-2' : '4-5-1';
        } else if (skillGapFromMedian < -2) {
            // Below average teams: defensive formations
            const options = ['4-5-1', '5-3-2', '4-4-2'];
            selectedFormation = options[Math.floor(Math.random() * options.length)];
        } else {
            // Middle tier teams: all formations possible, balanced preferred
            const options = ['4-4-2', '4-3-3', '4-5-1', '3-5-2', '5-3-2'];
            const weights = [0.3, 0.2, 0.2, 0.15, 0.15]; // 4-4-2 most likely

            let random = Math.random();
            for (let i = 0; i < options.length; i++) {
                random -= weights[i];
                if (random <= 0) {
                    selectedFormation = options[i];
                    break;
                }
            }
            selectedFormation = selectedFormation || '4-4-2'; // fallback
        }

        return selectedFormation;
    }

    // CRUD Operations for Players

    // Get team players
    getTeamPlayers(teamId, divisionId) {
        const team = this.getTeam(teamId, divisionId);
        return team ? team.players : [];
    }

    // Get specific player
    getPlayer(teamId, divisionId, playerIndex) {
        const players = this.getTeamPlayers(teamId, divisionId);
        return players[playerIndex];
    }

    // Update player data
    updatePlayer(teamId, divisionId, playerIndex, updates) {
        const players = this.getTeamPlayers(teamId, divisionId);
        if (players[playerIndex]) {
            Object.assign(players[playerIndex], updates);
            return players[playerIndex];
        }
        return null;
    }

    // Add player to team
    addPlayerToTeam(teamId, divisionId, player) {
        const team = this.getTeam(teamId, divisionId);
        if (team) {
            team.players.push(player);
            return player;
        }
        return null;
    }

    // Remove player from team
    removePlayerFromTeam(teamId, divisionId, playerIndex) {
        const team = this.getTeam(teamId, divisionId);
        if (team && team.players[playerIndex]) {
            return team.players.splice(playerIndex, 1)[0];
        }
        return null;
    }

    // CRUD Operations for Squad Management

    // Get current squad
    getSquad() {
        return this.state.squad;
    }

    // Set squad (when starting game)
    setSquad(players) {
        this.state.squad = players;
    }

    // Update player selection in squad
    updatePlayerSelection(playerIndex, selected) {
        if (this.state.squad[playerIndex]) {
            this.state.squad[playerIndex].selected = selected;
            return this.state.squad[playerIndex];
        }
        return null;
    }

    // Get selected players
    getSelectedPlayers() {
        return this.state.squad.filter(player => player.selected);
    }

    // Clear all player selections
    clearPlayerSelections() {
        this.state.squad.forEach(player => {
            player.selected = false;
        });
    }

    // Update player fitness
    updatePlayerFitness(playerIndex, fitness) {
        if (this.state.squad[playerIndex]) {
            this.state.squad[playerIndex].fitness = Math.max(0, Math.min(100, fitness));
            return this.state.squad[playerIndex];
        }
        return null;
    }

    // Update squad player properties
    updateSquadPlayer(playerIndex, updates) {
        if (this.state.squad[playerIndex]) {
            Object.assign(this.state.squad[playerIndex], updates);
            return this.state.squad[playerIndex];
        }
        return null;
    }

    // Add player to squad (from transfers)
    addToSquad(player) {
        this.state.squad.push({
            ...player,
            selected: false
        });
        return player;
    }

    // Get next unplayed fixture for the player's team
    getNextFixture() {
        const session = this.getGameSession();
        return this.state.fixtures.find(f =>
            !f.played &&
            (f.home === session.selectedTeamId || f.away === session.selectedTeamId)
        );
    }

    // Get all fixtures for a specific round
    getRoundFixtures(roundNumber) {
        return this.state.fixtures.filter(f => f.round === roundNumber);
    }

    // Get upcoming fixtures for player's team
    getUpcomingFixtures(limit = 5) {
        const session = this.getGameSession();
        return this.state.fixtures
            .filter(f => !f.played && (f.home === session.selectedTeamId || f.away === session.selectedTeamId))
            .slice(0, limit);
    }

    // Get recent results for player's team
    getRecentResults(limit = 5) {
        const session = this.getGameSession();
        return this.state.fixtures
            .filter(f => f.played && (f.home === session.selectedTeamId || f.away === session.selectedTeamId))
            .slice(-limit)
            .reverse();
    }

    // Update fixture result
    updateFixtureResult(matchNumber, homeScore, awayScore) {
        const fixture = this.state.fixtures.find(f => f.matchNumber === matchNumber);
        if (fixture) {
            fixture.played = true;
            fixture.homeScore = homeScore;
            fixture.awayScore = awayScore;
            return fixture;
        }
        return null;
    }

    // Add these new methods to the GameStateRepository class, after the existing methods

    // CRUD Operations for Multi-Division Fixtures

    // Set fixtures for all divisions
    setAllFixtures(allFixtures) {
        this.state.allFixtures = allFixtures;
    }

    // Get all fixtures for all divisions
    getAllFixtures() {
        return this.state.allFixtures || {};
    }

    // Get fixtures for specific division
    getDivisionFixtures(divisionId) {
        const allFixtures = this.getAllFixtures();
        return allFixtures[divisionId] || [];
    }

    // Update fixture result in specific division
    updateDivisionFixtureResult(divisionId, matchNumber, homeScore, awayScore) {
        const divisionFixtures = this.getDivisionFixtures(divisionId);
        const fixture = divisionFixtures.find(f => f.matchNumber === matchNumber);
        if (fixture) {
            fixture.played = true;
            fixture.homeScore = homeScore;
            fixture.awayScore = awayScore;
            return fixture;
        }
        return null;
    }

    // CRUD Operations for Multi-Division League Tables

    // Set league tables for all divisions
    setAllLeagueTables(allTables) {
        this.state.allLeagueTables = allTables;
    }

    // Get all league tables
    getAllLeagueTables() {
        return this.state.allLeagueTables || {};
    }

    // Get league table for specific division
    getDivisionLeagueTable(divisionId) {
        const allTables = this.getAllLeagueTables();
        return allTables[divisionId] || [];
    }

    // Get current viewing division (for UI)
    getCurrentViewingDivision() {
        return this.state.currentViewingDivision || this.state.currentDivision;
    }

    // Set current viewing division (for UI)
    setCurrentViewingDivision(divisionId) {
        this.state.currentViewingDivision = parseInt(divisionId);
    }

    // Update the existing getNextFixture method to work with multi-division fixtures
    getNextFixture() {
        const session = this.getGameSession();
        const playerDivisionFixtures = this.getDivisionFixtures(session.currentDivision);
        return playerDivisionFixtures.find(f =>
            !f.played &&
            (f.home === session.selectedTeamId || f.away === session.selectedTeamId)
        );
    }

    // Update the existing fixtures methods to work with player's division
    getRoundFixtures(roundNumber) {
        const session = this.getGameSession();
        const playerDivisionFixtures = this.getDivisionFixtures(session.currentDivision);
        return playerDivisionFixtures.filter(f => f.round === roundNumber);
    }

    // Get upcoming fixtures for player's team (from player's division only)
    getUpcomingFixtures(limit = 5) {
        const session = this.getGameSession();
        const playerDivisionFixtures = this.getDivisionFixtures(session.currentDivision);
        return playerDivisionFixtures
            .filter(f => !f.played && (f.home === session.selectedTeamId || f.away === session.selectedTeamId))
            .slice(0, limit);
    }

    // Get recent results for player's team (from player's division only)
    getRecentResults(limit = 5) {
        const session = this.getGameSession();
        const playerDivisionFixtures = this.getDivisionFixtures(session.currentDivision);
        return playerDivisionFixtures
            .filter(f => f.played && (f.home === session.selectedTeamId || f.away === session.selectedTeamId))
            .slice(-limit)
            .reverse();
    }

    // Update the existing updateFixtureResult to work with player's division
    updateFixtureResult(matchNumber, homeScore, awayScore) {
        const session = this.getGameSession();
        return this.updateDivisionFixtureResult(session.currentDivision, matchNumber, homeScore, awayScore);
    }

    // Override the existing getLeagueTable to return current viewing division
    getLeagueTable() {
        const viewingDivision = this.getCurrentViewingDivision();
        return this.getDivisionLeagueTable(viewingDivision);
    }

    // Set transfer list
    setTransferList(transfers) {
        this.state.transferList = transfers;
    }

    // Get transfer list
    getTransferList() {
        return this.state.transferList;
    }

    // Add player to transfer market
    addToTransferMarket(player) {
        this.state.transferList.push(player);
        return player;
    }

    // Remove player from transfer market
    removeFromTransferMarket(playerIndex) {
        if (this.state.transferList[playerIndex]) {
            return this.state.transferList.splice(playerIndex, 1)[0];
        }
        return null;
    }

    // CRUD Operations for Editor State

    // Set editor selected team
    setEditorSelection(teamId, divisionId) {
        this.state.editorSelectedTeamId = teamId;
        this.state.editorSelectedDivision = divisionId;
    }

    // Get editor selection
    getEditorSelection() {
        return {
            teamId: this.state.editorSelectedTeamId,
            divisionId: this.state.editorSelectedDivision
        };
    }

    // Clear editor selection
    clearEditorSelection() {
        this.state.editorSelectedTeamId = null;
        this.state.editorSelectedDivision = null;
    }

    // Utility Methods

    // Reset entire state
    reset() {
        this.state = {
            currentTeam: null,
            currentDivision: 1,
            currentSeason: 1995,
            currentMatch: 1,
            budget: 2500000,
            selectedTeamId: null,
            squad: [],
            transferList: [],
            allFixtures: {},
            allLeagueTables: {},
            currentViewingDivision: 1,
            editorSelectedTeamId: null,
            editorSelectedDivision: null,
            teamsData: {}
        };
        this.initialize();
    }

    // Store completed season data
    storeCompletedSeason() {
        const session = this.getGameSession();
        const allTables = this.getAllLeagueTables();
        const allFixtures = this.getAllFixtures();

        const seasonData = {
            season: session.currentSeason,
            leagueTables: JSON.parse(JSON.stringify(allTables)), // Deep copy
            fixtures: JSON.parse(JSON.stringify(allFixtures)), // Deep copy
            playerDivision: session.currentDivision,
            playerTeamId: session.selectedTeamId
        };

        this.state.seasonHistory.push(seasonData);
    }

    // Get available seasons for browsing
    getAvailableSeasons() {
        const currentSeason = this.getGameSession().currentSeason;
        const seasons = this.state.seasonHistory.map(s => s.season);
        seasons.push(currentSeason); // Add current season
        return seasons.sort((a, b) => b - a); // Most recent first
    }

    // Get data for specific season
    getSeasonData(season) {
        if (season === this.getGameSession().currentSeason) {
            // Return current season data
            return {
                season: season,
                leagueTables: this.getAllLeagueTables(),
                fixtures: this.getAllFixtures(),
                playerDivision: this.getGameSession().currentDivision,
                playerTeamId: this.getGameSession().selectedTeamId
            };
        }

        return this.state.seasonHistory.find(s => s.season === season);
    }

    // Set which season we're currently viewing
    setViewingSeason(season) {
        this.state.currentViewingSeason = season;
    }

    // Get which season we're currently viewing
    getViewingSeason() {
        // If no specific viewing season is set, return current season
        if (!this.state.currentViewingSeason) {
            return this.getGameSession().currentSeason;
        }
        return this.state.currentViewingSeason;
    }

    // Get league table for viewing season/division
    getViewingLeagueTable(divisionId) {
        const viewingSeason = this.getViewingSeason();
        const currentSeason = this.getGameSession().currentSeason;

        // If viewing current season, use existing method
        if (viewingSeason === currentSeason) {
            return this.getDivisionLeagueTable(divisionId);
        }

        // For historical seasons, get from stored data
        const seasonData = this.getSeasonData(viewingSeason);
        if (seasonData && seasonData.leagueTables && seasonData.leagueTables[divisionId]) {
            return seasonData.leagueTables[divisionId];
        }

        // Fallback to current season data if historical data not found
        return this.getDivisionLeagueTable(divisionId);
    }

    updateBudget(amount) {
        this.state.budget += amount;

        // Emit budget change event so controllers can update themselves
        eventBus.emit('budget_changed', {
            source: 'budget_update',
            newBudget: this.state.budget,
            change: amount
        });

        return this.state.budget;
    }

    // Get budget
    getBudget() {
        return this.state.budget;
    }

    // Check if can afford
    canAfford(amount) {
        return this.state.budget >= amount;
    }

    // Sync squad with current team data (call after editing a team that's currently being managed)
    syncSquadWithTeamData() {
        if (this.state.selectedTeamId && this.state.currentDivision) {
            const currentTeam = this.getTeam(this.state.selectedTeamId, this.state.currentDivision);
            if (currentTeam) {
                // Update squad players with any changes made in editor, preserve selections
                this.state.squad = currentTeam.players.map(teamPlayer => {
                    const squadPlayer = this.state.squad.find(p => p.name === teamPlayer.name);
                    return {
                        ...teamPlayer,
                        selected: squadPlayer ? squadPlayer.selected : false
                    };
                });
            }
        }
    }

    // CRUD Operations for Facilities

    // Get facilities
    getFacilities() {
        return this.state.facilities || { medical: 1, training: 1, academy: 1 };
    }

    // Update facility level
    updateFacility(facilityType, level) {
        if (!this.state.facilities) {
            this.state.facilities = { medical: 1, training: 1, academy: 1 };
        }
        this.state.facilities[facilityType] = level;
        return this.state.facilities[facilityType];
    }

    // Get facility level
    getFacilityLevel(facilityType) {
        if (!this.state.facilities) {
            this.state.facilities = { medical: 1, training: 1, academy: 1 };
        }
        return this.state.facilities[facilityType] || 1;
    }

    getStadiumCapacity() {
        return this.state.stadiumCapacity || 5000;
    }

    setStadiumCapacity(capacity) {
        this.state.stadiumCapacity = capacity;
    }

    // Get starting budget based on division
    getStartingBudgetForDivision(division) {
        const budgetByDivision = {
            1: 25_000_000,  // Division 1: 25M NOK (€2.5M) - can afford multiple 70+ skill players
            2: 12_000_000,  // Division 2: 12M NOK (€1.2M) - can afford some 65-70 skill players  
            3: 5_000_000,   // Division 3: 5M NOK (€500k) - can afford decent 60-65 skill players
            // Easy to extend: just add more divisions here
            // 4: 25000,  // Division 4: 25K (example)
            // 5: 10000,  // Division 5: 10K (example)
        };

        return budgetByDivision[division] || 50000; // Default to lowest budget for unknown divisions
    }

    // Set budget based on division
    setBudgetForDivision(division) {
        const budget = this.getStartingBudgetForDivision(division);
        this.state.budget = budget;
        console.log(`Set budget to NOK ${budget.toLocaleString()} for Division ${division}`);
        return budget;
    }

    // Add match income (gate receipts)
    addMatchIncome(isHome, opponentTeamId = null) {
        if (isHome) {
            const session = this.getGameSession();
            const stadiumCapacity = this.getStadiumCapacity();
            const incomeMultiplier = facilitiesController.getIncomeMultiplierForCapacity(stadiumCapacity);
            let baseMatchIncome = this.getBaseHomeGameIncome(session.currentDivision);

            // Apply opponent-based multiplier if opponent is specified
            if (opponentTeamId) {
                const opponentMultiplier = this.getOpponentAttractiveness(opponentTeamId, session.currentDivision);
                baseMatchIncome = Math.round(baseMatchIncome * opponentMultiplier);
            }

            // Apply stadium multiplier
            const totalIncome = Math.round(baseMatchIncome * incomeMultiplier);

            // Add some randomness (±15%)
            const randomFactor = 0.85 + (Math.random() * 0.3); // 0.85 to 1.15
            const finalIncome = Math.round(totalIncome * randomFactor);

            this.updateBudget(finalIncome);

            Utils.showToast(`Gate receipts: NOK ${finalIncome.toLocaleString()}`, "success");
        }
    }

    // Get base home game income for division
    getBaseHomeGameIncome(division) {
        const baseIncome = {
            1: 500_000,   // Division 1: 500k per home match (€50k)
            2: 250_000,   // Division 2: 250k per home match (€25k)
            3: 120_000    // Division 3: 120k per home match (€12k)
        };
        return baseIncome[division] || 1;
    }

    // Add this new method after addMatchIncome():
    getOpponentAttractiveness(opponentTeamId, divisionId) {
        const leagueTable = this.getDivisionLeagueTable(divisionId);

        if (!leagueTable || leagueTable.length === 0) {
            return 1.0; // Default multiplier if no table data
        }

        const opponentTeam = leagueTable.find(team => team.teamId === opponentTeamId);

        if (!opponentTeam) {
            return 1.0; // Default multiplier if opponent not found
        }

        const totalTeams = leagueTable.length;
        const opponentPosition = opponentTeam.position;

        // Dampened opponent-based multipliers (0.8x to 1.2x range)

        if (opponentPosition <= Math.ceil(totalTeams * 0.25)) {
            // Top 25% of teams (positions 1-4 in 16-team league)
            return 1.1 + (Math.random() * 0.1); // 1.1x to 1.2x
        } else if (opponentPosition <= Math.ceil(totalTeams * 0.5)) {
            // Second quarter (positions 5-8 in 16-team league)
            return 1.0 + (Math.random() * 0.1); // 1.0x to 1.1x
        } else if (opponentPosition <= Math.ceil(totalTeams * 0.75)) {
            // Third quarter (positions 9-12 in 16-team league)
            return 0.9 + (Math.random() * 0.1); // 0.9x to 1.0x
        } else {
            // Bottom 25% of teams (positions 13-16 in 16-team league)
            return 0.8 + (Math.random() * 0.1); // 0.8x to 0.9x
        }
    }

    getExpectedOpponentMultiplier(opponentTeamId, divisionId) {
        const leagueTable = this.getDivisionLeagueTable(divisionId);

        if (!leagueTable || leagueTable.length === 0) {
            return 1.0; // Default multiplier if no table data
        }

        const opponentTeam = leagueTable.find(team => team.teamId === opponentTeamId);

        if (!opponentTeam) {
            return 1.0; // Default multiplier if opponent not found
        }

        const totalTeams = leagueTable.length;
        const opponentPosition = opponentTeam.position;

        // Return the average expected multiplier (dampened ranges)

        if (opponentPosition <= Math.ceil(totalTeams * 0.25)) {
            // Top 25% of teams: average of 1.1x to 1.2x = 1.15x
            return 1.15;
        } else if (opponentPosition <= Math.ceil(totalTeams * 0.5)) {
            // Second quarter: average of 1.0x to 1.1x = 1.05x
            return 1.05;
        } else if (opponentPosition <= Math.ceil(totalTeams * 0.75)) {
            // Third quarter: average of 0.9x to 1.0x = 0.95x
            return 0.95;
        } else {
            // Bottom 25%: average of 0.8x to 0.9x = 0.85x
            return 0.85;
        }
    }

    // Add season-end position bonus
    addSeasonEndBonus(finalPosition, totalTeams, wasPromoted = false, newDivision = null) {
        const session = this.getGameSession();

        // Base bonus amounts by division
        const baseBonuses = {
            1: 8_000_000,  // Division 1: 8M NOK
            2: 4_000_000,  // Division 2: 4M NOK
            3: 1_000_000   // Division 3: 1M NOK
        };

        const baseBonus = baseBonuses[session.currentDivision] || 100000;

        // Higher finish = bigger bonus (1st place gets full bonus, last place gets 25%)
        const positionMultiplier = 1.25 - (finalPosition / totalTeams);
        const seasonBonus = Math.round(baseBonus * positionMultiplier);

        this.updateBudget(seasonBonus);
        Utils.showToast(`Season bonus: NOK ${seasonBonus.toLocaleString()} (${finalPosition}/${totalTeams})`, "success");

        // Add promotion bonus only if actually promoted this season
        if (wasPromoted && newDivision) {
            const promotionBonuses = {
                2: 8_000_000,  //  8M NOK for reaching Division 2
                1: 16_000_000  // 16M NOK for reaching Division 1
            };

            if (promotionBonuses[newDivision]) {
                const promotionBonus = promotionBonuses[newDivision];
                this.updateBudget(promotionBonus);
                Utils.showToast(`Promotion bonus: NOK ${promotionBonus.toLocaleString()}!`, "success");
            }
        }
    }

    // Handle player purchase transaction
    handlePlayerPurchase(purchaseData) {
        const { player, playerIndex, cost } = purchaseData;

        // Internal validation - handle failures here
        if (!this.canAfford(cost)) {
            const shortfall = cost - this.getBudget();
            Utils.showToast(`Cannot afford ${player.name}. Need NOK ${shortfall.toLocaleString()} more.`, 'error');
            return; // Exit early, no event emitted
        }

        const transferList = this.getTransferList();
        if (playerIndex < 0 || playerIndex >= transferList.length) {
            Utils.showToast('Player no longer available!', 'error');
            return; // Exit early
        }

        // Success path - only reached if validation passes
        this.updateBudget(-cost);
        const newPlayer = {
            id: player.id,
            name: player.name,
            position: player.position,
            age: player.age,
            skill: player.skill,
            value: player.value,
            fitness: 70 + Math.floor(Math.random() * 26), // Random fitness 70-95
            selected: false
        };
        this.addToSquad(newPlayer);
        this.removeFromTransferMarket(playerIndex);

        // Only emit on success
        eventBus.emit('player_purchased', {
            player: newPlayer,
            cost: cost
        });
    }

    // Handle match completion - update fixture and trigger other events
    handleMatchCompleted(matchData) {
        const { fixture, homeScore, awayScore, isPlayerHome } = matchData;

        try {
            // Update fixture result
            this.updateFixtureResult(fixture.matchNumber, homeScore, awayScore);
            eventBus.emit('fixture_updated', { fixture, homeScore, awayScore });

            // Update current round number
            const nextMatch = this.getNextFixture();
            const currentRound = nextMatch ? nextMatch.round : 'Season Complete';
            this.updateGameState('currentMatch', currentRound);

            // Add match income for home games
            if (isPlayerHome) {
                const opponentTeamId = isPlayerHome ? fixture.away : fixture.home;
                this.addMatchIncome(true, opponentTeamId);
                eventBus.emit('budget_changed', { source: 'match_income' });
            }

        } catch (error) {
            // Handle error internally - no failed event emission
            console.error('Match completion handling failed:', error);
            Utils.showToast('Match processing failed. Some updates may not have been applied.', 'error');
        }
    }

    // Handle facility upgrade transaction
    handleFacilityUpgrade(upgradeData) {
        const { facilityType, facilityName, currentLevel, nextLevel, cost } = upgradeData;

        // Internal validation
        if (nextLevel > 4) {
            Utils.showToast(`${facilityName} is already at maximum level`, 'error');
            return;
        }

        if (!this.canAfford(cost)) {
            const shortfall = cost - this.getBudget();
            Utils.showToast(`Cannot afford ${facilityName} upgrade. Need NOK ${shortfall.toLocaleString()} more.`, 'error');
            return;
        }

        // Success path
        this.updateBudget(-cost);
        this.updateFacility(facilityType, nextLevel);

        eventBus.emit('facility_upgraded', {
            facilityType: facilityType,
            facilityName: facilityName,
            newLevel: nextLevel,
            cost: cost
        });
    }

    // Handle stadium upgrade transaction
    handleStadiumUpgrade(upgradeData) {
        const { currentCapacity, nextCapacity, cost } = upgradeData;

        // Internal validation
        if (!nextCapacity) {
            Utils.showToast('Stadium is already at maximum capacity', 'error');
            return;
        }

        if (!this.canAfford(cost)) {
            const shortfall = cost - this.getBudget();
            Utils.showToast(`Cannot afford stadium upgrade. Need NOK ${shortfall.toLocaleString()} more.`, 'error');
            return;
        }

        // Success path
        this.updateBudget(-cost);
        this.setStadiumCapacity(nextCapacity);

        eventBus.emit('stadium_upgraded', {
            oldCapacity: currentCapacity,
            newCapacity: nextCapacity,
            cost: cost
        });
    }

    handleGameSave(saveData) {
        const { slotName, teamName, division, season, currentMatch } = saveData;

        // Add this debug line
        console.log('handleGameSave called, this:', this);
        console.log('typeof this.getCompleteState:', typeof this.getCompleteState);

        try {
            const gameState = this.getCompleteState();
            const saveDataPackage = {
                gameState: gameState,
                saveDate: new Date().toISOString(),
                teamName: teamName,
                division: division,
                season: season,
                currentMatch: currentMatch || 1
            };

            localStorage.setItem(`fm95_save_${slotName}`, JSON.stringify(saveDataPackage));

            eventBus.emit('game_saved', {
                slotName: slotName,
                teamName: teamName
            });

            Utils.showToast(`Game saved to ${slotName}!`, "success");

        } catch (error) {
            if (error.name === 'QuotaExceededError') {
                Utils.showToast('Save failed: Not enough storage space', "error");
            } else {
                Utils.showToast(`Save failed: ${error.message}`, "error");
            }
        }
    }

    handleGameLoad(loadData) {
        const { slotName } = loadData;

        try {
            const saveDataStr = localStorage.getItem(`fm95_save_${slotName}`);
            if (!saveDataStr) {
                Utils.showToast('No save found!', "error");
                return;
            }

            const saveDataPackage = JSON.parse(saveDataStr);

            if (!this.validateLoadedState(saveDataPackage.gameState)) {
                Utils.showToast('Save file is corrupted!', "error");
                return;
            }

            // Reset editor state before loading (don't restore temporary editor selections)
            const stateToLoad = {
                ...saveDataPackage.gameState,
                editorSelectedTeamId: null,
                editorSelectedDivision: null
            };

            this.setCompleteState(stateToLoad);

            eventBus.emit('game_loaded', {
                slotName: slotName,
                gameState: saveDataPackage.gameState,
                saveInfo: {
                    teamName: saveDataPackage.teamName,
                    division: saveDataPackage.division,
                    season: saveDataPackage.season,
                    saveDate: saveDataPackage.saveDate
                }
            });

            Utils.showToast(`Game loaded from ${slotName}!`, "success");

        } catch (error) {
            Utils.showToast(`Load failed: ${error.message}`, "error");
        }
    }

    // Handle season browsing request
    handleSeasonBrowseRequested(browseData) {
        const { targetSeason } = browseData;

        // Internal validation
        const availableSeasons = this.getAvailableSeasons();
        if (!availableSeasons.includes(targetSeason)) {
            Utils.showToast(`Season ${targetSeason} is not available for viewing`, 'error');
            return; // Exit early
        }

        const currentViewing = this.getViewingSeason();
        if (currentViewing === targetSeason) {
            Utils.showToast(`Already viewing season ${targetSeason}`, 'info');
            return; // Exit early, no change needed
        }

        // Success path - update viewing season
        this.setViewingSeason(targetSeason);

        // Emit success event
        eventBus.emit('viewing_season_changed', {
            previousSeason: currentViewing,
            newSeason: targetSeason
        });
    }

    validateLoadedState(gameState) {
        // Check essential game session properties
        if (!gameState.selectedTeamId || !gameState.currentDivision || !gameState.squad) {
            return false;
        }

        // Validate division number
        if (![1, 2, 3].includes(gameState.currentDivision)) {
            return false;
        }

        // Validate budget
        if (typeof gameState.budget !== 'number' || gameState.budget < 0) {
            return false;
        }

        // Validate squad
        if (!Array.isArray(gameState.squad)) {
            return false;
        }

        // Validate squad players have required fields
        for (const player of gameState.squad) {
            if (!player.id || !player.name || !player.position ||
                typeof player.age !== 'number' || typeof player.skill !== 'number' ||
                typeof player.value !== 'number' || typeof player.fitness !== 'number') {
                return false;
            }

            // Validate position is valid
            if (!['GK', 'DEF', 'MID', 'ATK'].includes(player.position)) {
                return false;
            }
        }

        // Validate teams data exists
        if (!gameState.teamsData || Object.keys(gameState.teamsData).length === 0) {
            return false;
        }

        // Validate facilities exist and have valid levels
        if (gameState.facilities) {
            const facilityTypes = ['medical', 'training', 'academy'];
            for (const facilityType of facilityTypes) {
                const level = gameState.facilities[facilityType];
                if (typeof level !== 'number' || level < 1 || level > 4) {
                    return false;
                }
            }
        }

        // Validate season and match numbers
        if (typeof gameState.currentSeason !== 'number' || gameState.currentSeason < 1994) {
            return false;
        }

        if (typeof gameState.currentMatch !== 'number') {
            return false;
        }

        // Validate fixtures and league tables exist
        if (!gameState.allFixtures || !gameState.allLeagueTables) {
            return false;
        }

        return true;
    }

    // Handle player sell transaction
    handlePlayerSell(sellData) {
        const { playerIndex, player, sellPrice } = sellData;

        const squad = this.getSquad();

        // Validate the sale
        if (playerIndex < 0 || playerIndex >= squad.length) {
            Utils.showToast(`Cannot sell ${player.name} - player not found!`, 'error');
            return;
        }

        if (squad.length <= 11) {
            Utils.showToast(`Cannot sell ${player.name} - team needs at least 11 players!`, 'error');
            return;
        }

        // Perform the sale
        this.updateBudget(sellPrice);
        const removedPlayer = squad.splice(playerIndex, 1)[0];

        // Emit success event with all data needed
        eventBus.emit('player_sold', {
            player: removedPlayer,
            sellPrice: sellPrice,
            newSquadSize: squad.length
        });
    }

    // Handle editor populate request
    handleEditorPopulateRequested(populateData) {
        const { teamId, divisionId } = populateData;

        const team = this.getTeam(teamId, divisionId);
        if (!team) {
            Utils.showToast('Selected team not found', 'error');
            return;
        }

        // Emit success with team data - this should NOT call populateTeamEditor again
        eventBus.emit('editor_populated', {
            team: team,
            divisionId: divisionId
        });
    }

    handleEditorSaveRequested(formData) {
        try {
            let changesSaved = 0;

            // Check for validation errors from the controller
            if (formData.errors.length > 0) {
                throw new Error(formData.errors.join(', '));
            }

            // Process team changes
            formData.teamChanges.forEach(change => {
                if (change.field === 'teamName') {
                    this.updateTeamName(change.teamId, change.division, change.value);
                    changesSaved++;
                }
            });

            // Process player changes
            formData.playerChanges.forEach(change => {
                const updates = {};
                updates[change.field] = change.value;
                this.updatePlayer(change.teamId, change.division, change.playerIndex, updates);
                changesSaved++;
            });

            // Sync squad if editing current team
            this.syncSquadWithTeamData();

            // Emit success event
            eventBus.emit('editor_saved');

            if (changesSaved > 0) {
                Utils.showToast(`${changesSaved} changes saved successfully`, 'success');
            }

        } catch (error) {
            Utils.showToast(`Save failed: ${error.message}`, 'error');
            console.error('Editor save failed:', error);
        }
    }

    handleEditorPlayerGenerationRequested(generationData) {
        const { teamId, divisionId, position } = generationData;

        const team = this.getTeam(teamId, divisionId);
        if (!team) {
            Utils.showToast('Team not found', 'error');
            return;
        }

        if (team.players.length >= 25) {
            Utils.showToast('Cannot add player - team already has maximum of 25 players!', 'error');
            return;
        }

        // Generate the player
        const positions = ['GK', 'DEF', 'MID', 'ATK'];
        const selectedPosition = position || positions[Math.floor(Math.random() * positions.length)];
        const names = norwegianNameGenerator.generateUniqueNames(1);
        const newPlayer = squadManager.createPlayer(names[0], selectedPosition);

        // Add to team
        this.addPlayerToTeam(teamId, divisionId, newPlayer);

        // Emit success
        eventBus.emit('editor_player_generated', {
            playerName: newPlayer.name
        });
    }

    handleEditorPlayerRemovalRequested(removalData) {
        const { teamId, divisionId, playerIndex } = removalData;

        const team = this.getTeam(teamId, divisionId);
        if (!team || !team.players[playerIndex]) {
            Utils.showToast('Player not found!', 'error');
            return;
        }

        if (team.players.length <= 11) {
            Utils.showToast('Cannot remove player - team must have at least 11 players!', 'error');
            return;
        }

        const playerName = team.players[playerIndex].name;
        this.removePlayerFromTeam(teamId, divisionId, playerIndex);

        // Emit success
        eventBus.emit('editor_player_removed', {
            playerName: playerName
        });
    }

    // Add method to save all editor changes (extract from existing saveTeamChanges)
    saveAllEditorChanges() {
        // Move the existing saveTeamChanges logic here, or call it
        // This handles text inputs, radio buttons, etc.

        let changesSaved = 0;
        let errors = [];

        // Handle text and number inputs
        document.querySelectorAll('#editor-content .editable-input').forEach(input => {
            // Existing validation and saving logic...
        });

        // Handle position radio buttons  
        document.querySelectorAll('#editor-content input[type="radio"]:checked').forEach(radio => {
            // Existing radio button handling...
        });

        if (errors.length > 0) {
            throw new Error(errors.join(', '));
        }

        return changesSaved;
    }

    getCompleteState() {
        return {
            ...this.state
        };
    }

    setCompleteState(gameState) {
        this.state = { ...gameState };
    }

    initializeEventListeners() {
        eventBus.on('player_purchase_requested', (data) => this.handlePlayerPurchase(data));
        eventBus.on('match_completed', (data) => this.handleMatchCompleted(data));

        // New facility upgrade listeners
        eventBus.on('facility_upgrade_requested', (data) => this.handleFacilityUpgrade(data));
        eventBus.on('stadium_upgrade_requested', (data) => this.handleStadiumUpgrade(data));

        // New save/load listeners
        eventBus.on('game_save_requested', (data) => this.handleGameSave(data));
        eventBus.on('game_load_requested', (data) => this.handleGameLoad(data));

        // New player sell listener
        eventBus.on('player_sell_requested', (data) => this.handlePlayerSell(data));

        // New season browsing listener
        eventBus.on('season_browse_requested', (data) => this.handleSeasonBrowseRequested(data));

        // New editor listeners
        eventBus.on('editor_save_requested', (data) => this.handleEditorSaveRequested(data));
        eventBus.on('editor_player_generation_requested', (data) => this.handleEditorPlayerGenerationRequested(data));
        eventBus.on('editor_player_removal_requested', (data) => this.handleEditorPlayerRemovalRequested(data));
        eventBus.on('editor_populate_requested', (data) => this.handleEditorPopulateRequested(data));
    }

}

// Create global repository instance
const gameRepository = new GameStateRepository();