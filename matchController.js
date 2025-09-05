// matchController.js - Match Flow and Coordination

class MatchController {
    constructor() {
        // Initialize match controller
    }

    // Common method to get teams and generate match result
    getMatchTeamsAndResult() {
        const selectedPlayers = gameRepository.getSelectedPlayers();
        if (selectedPlayers.length !== 11) {
            Utils.showToast("You must select exactly 11 players before playing a match!", "error");
            appController.showTab('tactics', false);
            return null;
        }

        if (!squadManager.checkFormationValidity()) {
            Utils.showToast("You cannot play with an invalid formation! Please adjust your team selection.", "error");
            appController.showTab('tactics', false);
            return null;
        }

        const session = gameRepository.getGameSession();
        const nextFixture = gameRepository.getNextFixture();

        if (!nextFixture) {
            Utils.showToast("No more matches this season! Start a new season.", "info");
            return null;
        }

        const isPlayerHome = nextFixture.home === session.selectedTeamId;

        // Convert player squad to match format
        const playerTeam = matchSimulator.convertSquadToMatchFormat(gameRepository.getSquad());

        // Get the actual opponent team from the fixture
        const opponentTeamId = isPlayerHome ? nextFixture.away : nextFixture.home;
        const opponentTeamData = gameRepository.getTeam(opponentTeamId, session.currentDivision);
        const opponentTeam = matchSimulator.convertSquadToMatchFormat(opponentTeamData.players);

        // Set up teams for simulation
        const homeTeam = isPlayerHome ? playerTeam : opponentTeam;
        const awayTeam = isPlayerHome ? opponentTeam : playerTeam;

        // Generate match events with new realistic engine
        const matchEvents = generateMatchResults(homeTeam.stats, awayTeam.stats, homeTeam.players, awayTeam.players);

        // Calculate final scores
        let homeScore = 0;
        let awayScore = 0;

        matchEvents.forEach(event => {
            if (event.type === 'goal') {
                if (event.possession === 'home') {
                    homeScore++;
                } else {
                    awayScore++;
                }
            }
        });

        return {
            fixture: nextFixture,
            homeScore: homeScore,
            awayScore: awayScore,
            events: matchEvents,
            isPlayerHome: isPlayerHome,
            playerTeam: playerTeam,
            opponentTeam: opponentTeam
        };
    }

    // Simulate match using match simulator
    simulateMatch() {
        const result = this.getMatchTeamsAndResult();
        if (!result) return;

        // Store the result for later use
        this.pendingMatchResult = result;

        // Use the match simulator for visual simulation with the pre-calculated result
        matchSimulator.startSimulation(
            result.fixture.homeTeam,
            result.fixture.awayTeam,
            result.playerTeam,
            result.opponentTeam,
            result.isPlayerHome,
            result
        );
    }

    // Play next match (quick simulation)
    playNextMatch() {
        const result = this.getMatchTeamsAndResult();
        if (!result) return;

        const isHome = result.isPlayerHome;
        const opponentName = isHome ? result.fixture.awayTeam : result.fixture.homeTeam;

        const playerScore = isHome ? result.homeScore : result.awayScore;
        const opponentScore = isHome ? result.awayScore : result.homeScore;

        let resultText;
        if (playerScore > opponentScore) {
            resultText = "Victory! Great performance from the team!";
        } else if (playerScore < opponentScore) {
            resultText = "Disappointing result. The team needs to improve.";
        } else {
            resultText = "A fair result. Both teams played well.";
        }

        const scoreText = `Final Score: ${result.fixture.homeTeam} ${result.homeScore} - ${result.awayScore} ${result.fixture.awayTeam}`;

        // Process match result (this will handle fitness, etc.)
        this.processMatchResult(result.fixture, result.homeScore, result.awayScore, resultText, scoreText, result.events || []);
    }

    // Handle return from match simulation
    continueAfterMatch() {
        // Use the stored pending result
        const result = this.pendingMatchResult;
        if (!result) {
            console.error('No pending match result found');
            return;
        }

        // Hide match simulation interface
        Utils.toggleScreens(['game-interface'], ['match-simulation']);

        const isPlayerHome = result.isPlayerHome;
        const playerScore = isPlayerHome ? result.homeScore : result.awayScore;
        const opponentScore = isPlayerHome ? result.awayScore : result.homeScore;

        let resultText;
        if (playerScore > opponentScore) {
            resultText = "Victory! Great performance from the team!";
        } else if (playerScore < opponentScore) {
            resultText = "Disappointing result. The team needs to improve.";
        } else {
            resultText = "A fair result. Both teams played well.";
        }

        const scoreText = `Final Score: ${result.fixture.homeTeam} ${result.homeScore} - ${result.awayScore} ${result.fixture.awayTeam}`;

        // Then process the complete match result with events
        this.processMatchResult(result.fixture, result.homeScore, result.awayScore, resultText, scoreText, result.events || []);

        // Clear the pending result
        this.pendingMatchResult = null;
    }

    // Common match result processing
    processMatchResult(fixture, homeScore, awayScore, resultText, scoreText, events = []) {
        // Emit single event with all match data - let other systems handle the details
        eventBus.emit('match_completed', {
            fixture: fixture,
            homeScore: homeScore,
            awayScore: awayScore,
            resultText: resultText,
            scoreText: scoreText,
            events: events,
            possession: calculatePossession(events),
            isPlayerHome: fixture.home === gameRepository.getGameSession().selectedTeamId
        });
    }

    getPlayerNameById(playerId, opponentTeam) {
        // Check player's squad first
        const squad = gameRepository.getSquad();
        const squadPlayer = squad.find(p => p.id === playerId);
        if (squadPlayer) return squadPlayer.name;

        // Check opponent team players
        if (opponentTeam && opponentTeam.players) {
            // Check all opponent player arrays
            const allOpponentPlayers = [
                ...(opponentTeam.players.goalkeeper || []),
                ...(opponentTeam.players.defence || []),
                ...(opponentTeam.players.midfield || []),
                ...(opponentTeam.players.attack || [])
            ];

            const opponentPlayer = allOpponentPlayers.find(p => p.id === playerId);
            if (opponentPlayer) return opponentPlayer.name;
        }

        // Fallback: search all teams data if still not found
        const teamsData = gameRepository.getTeamsData();
        for (const divisionId in teamsData) {
            for (const team of teamsData[divisionId].teams) {
                const foundPlayer = team.players.find(p => p.id === playerId);
                if (foundPlayer) return foundPlayer.name;
            }
        }

        // Final fallback - should never happen with proper IDs
        console.warn(`Could not find player with ID ${playerId}`);
        return `Player #${playerId}`;
    }

    // Update player fitness after match
    updatePlayerFitness() {
        const squad = gameRepository.getSquad();
        const selectedPlayers = gameRepository.getSelectedPlayers();
        const formation = squadManager.getFormationInfo();

        selectedPlayers.forEach(player => {
            const playerIndex = squad.indexOf(player);

            // Base fitness loss by position
            let baseDrain;
            switch (player.position) {
                case 'GK':
                    baseDrain = 1; // Goalkeepers work least
                    break;
                case 'DEF':
                    baseDrain = 3; // Defenders moderate work
                    break;
                case 'MID':
                    baseDrain = 4; // Midfielders work most
                    break;
                case 'ATK':
                    baseDrain = 3; // Attackers high but less than midfield
                    break;
                default:
                    baseDrain = 4;
            }

            // Formation modifiers
            let formationMultiplier = 1.0;

            if (player.position === 'DEF') {
                // 3 at back = more ground to cover per defender
                if (formation.def <= 3) formationMultiplier = 1.2;      // 3 defenders cover more space
                else if (formation.def >= 5) formationMultiplier = 0.9; // 5 defenders share coverage
            }

            if (player.position === 'MID') {
                // More midfielders = shared workload
                if (formation.mid >= 5) formationMultiplier = 0.8;      // 5 mids share the work
                else if (formation.mid <= 2) formationMultiplier = 1.3; // 2 mids do all the work
                else if (formation.mid === 3) formationMultiplier = 1.1; // 3 mids work harder
            }

            if (player.position === 'ATK') {
                // Lone striker works harder than paired strikers
                if (formation.att === 1) formationMultiplier = 1.2;     // Lone striker isolated
                else if (formation.att >= 3) formationMultiplier = 0.9; // Multiple attackers support each other
            }

            // Age-based fitness multiplier
            let ageMultiplier = 1.0;
            if (player.age >= 24 && player.age < 29) {
                // Prime players: 20% less fitness drain
                ageMultiplier = 0.80;
            } else if (player.age < 20) {
                // Young players: 10% more fitness drain (less endurance)
                ageMultiplier = 1.1;
            } else if (player.age > 32) {
                // Older players: 20% more fitness drain
                ageMultiplier = 1.2;
            }

            // Calculate final drain (0-8 range becomes position-specific)
            const adjustedDrain = Math.round(baseDrain * formationMultiplier * ageMultiplier);
            const randomVariation = Math.floor(Math.random() * 3); // 0-2 random
            const totalDrain = adjustedDrain + randomVariation;

            const newFitness = Math.max(60, player.fitness - totalDrain);
            gameRepository.updatePlayerFitness(playerIndex, newFitness);
        });

        // Rest unselected players slightly
        squadManager.restUnselectedPlayers();
    }

    showSeasonComplete() {
        const session = gameRepository.getGameSession();
        const leagueTable = gameRepository.getDivisionLeagueTable(session.currentDivision);
        const playerTeam = leagueTable.find(team => team.teamId === session.selectedTeamId);

        // Process end of season (promotion/relegation)
        const seasonResult = gameEngine.processEndOfSeason();

        // Add season-end bonus based on final position
        gameRepository.addSeasonEndBonus(
            playerTeam.position,
            leagueTable.length,
            seasonResult.playerResult.result === 'promoted',
            seasonResult.playerResult.newDivision
        );

        // Emit single comprehensive season end event
        eventBus.emit('season_end_complete', {
            playerResult: seasonResult.playerResult,
            playerPosition: playerTeam.position,
            totalTeams: leagueTable.length
        });
    }

    handleSeasonEndComplete(seasonData) {
        const session = gameRepository.getGameSession();

        // Store completed season before starting new one
        if (session.currentSeason > 1994) {
            gameRepository.storeCompletedSeason();
        }

        // Process retirements
        const retiredPlayers = squadManager.processSeasonEndRetirements();

        // Age all players
        squadManager.processSeasonEndAging();

        // Process AI team squad changes
        squadManager.processAITeamSquadChanges();

        // Process skill development
        const developedPlayers = squadManager.processSeasonEndSkillDevelopment();

        // Process youth academy
        const promotedYouth = facilitiesController.processYouthDevelopment();

        // Refresh transfer market
        transfersController.refreshTransferMarket();

        // Reset all yellow cards for new season
        const squad = gameRepository.getSquad();
        squad.forEach(player => {
            if (player.yellowCards) {
                player.yellowCards = 0;
            }
            if (player.suspension) {
                delete player.suspension;
            }
            if (player.injury) {
                delete player.injury;
            }
        });

        // Start new season (this will increment season and create fixtures)
        gameEngine.startNewSeason();

        // Set viewing season to new current season
        const updatedSession = gameRepository.getGameSession();
        gameRepository.setViewingSeason(updatedSession.currentSeason);

        // Show player notifications and update UI
        this.finalizeSeasonTransition(seasonData, retiredPlayers, promotedYouth, developedPlayers);
    }

    // Replace the entire finalizeSeasonTransition method with this:
    finalizeSeasonTransition(seasonData, retiredPlayers, promotedYouth, developedPlayers = []) {
        this.showSeasonEndModal(seasonData, retiredPlayers, promotedYouth, developedPlayers);
    }

    showSeasonEndModal(seasonData, retiredPlayers, promotedYouth, developedPlayers) {
        const { playerResult, playerPosition, totalTeams } = seasonData;
        const { currentDivision } = gameRepository.getGameSession();
        const { promotionSpots, relegationSpots } = gameEngine.getPromotionRelegationInfo(currentDivision);

        const template = document.getElementById('season-end-modal-template');
        const modal = template.content.cloneNode(true);
        const resultTitle = modal.querySelector('#season-result-title');
        const resultMessage = modal.querySelector('#season-result-message');

        const outcomes = [
            {
                cond: playerResult.result === 'promoted',
                title: `🎉 PROMOTED to Division ${playerResult.newDivision}!`,
                msg: `Final position: ${playerPosition}/${totalTeams} - Outstanding achievement!`,
                color: '#28a745'
            },
            {
                cond: playerResult.result === 'relegated',
                title: `😞 Relegated to Division ${playerResult.newDivision}`,
                msg: `Final position: ${playerPosition}/${totalTeams} - Time to rebuild and bounce back!`,
                color: '#dc3545'
            },
            {
                cond: currentDivision === 1 && playerPosition === 1,
                title: `🏆 DIVISION 1 CHAMPIONS!`,
                msg: `Unbeatable! You've conquered the top division and proven you're the best manager in the league!`,
                color: '#FFD700'
            },
            {
                cond: playerPosition <= promotionSpots,
                title: `Season Complete - Division ${currentDivision}`,
                msg: `Final position: ${playerPosition}/${totalTeams} - 🏆 Excellent season! Just missed out on promotion.`,
                color: '#17a2b8'
            },
            {
                cond: playerPosition > totalTeams - relegationSpots,
                title: `Season Complete - Division ${currentDivision}`,
                msg: `Final position: ${playerPosition}/${totalTeams} - ⚠️ Survived relegation. Need to strengthen for next season.`,
                color: '#17a2b8'
            }
        ];

        const outcome = outcomes.find(o => o.cond) || {
            title: `Season Complete - Division ${currentDivision}`,
            msg: `Final position: ${playerPosition}/${totalTeams} - 📊 Mid-table finish. Room for improvement next season.`,
            color: '#17a2b8'
        };

        resultTitle.textContent = outcome.title;
        resultTitle.style.color = outcome.color;
        resultMessage.textContent = outcome.msg;

        this.populatePlayerChanges(modal, retiredPlayers, promotedYouth, developedPlayers);

        const closeModal = () => {
            document.querySelector('.modal-overlay')?.remove();
            uiController.refreshAll();
        };

        modal.querySelector('.modal-close-btn').onclick = closeModal;
        modal.querySelector('#continue-to-next-season').onclick = closeModal;
        const overlay = modal.querySelector('.modal-overlay');
        overlay.addEventListener('click', e => e.target === overlay && closeModal());

        document.body.appendChild(modal);
    }

    // Add this new method after showSeasonEndModal:
    populatePlayerChanges(modal, retiredPlayers, promotedYouth, developedPlayers) {
        const retirementsDiv = modal.querySelector('#retirements-list');
        const skillDevDiv = modal.querySelector('#skill-development-list');
        const youthAcademyDiv = modal.querySelector('#youth-academy-list');

        // Retirements
        if (retiredPlayers.length > 0) {
            const retirementsTitle = document.createElement('h5');
            retirementsTitle.textContent = 'Player Retirements:';
            retirementsTitle.style.color = '#dc3545';
            retirementsDiv.appendChild(retirementsTitle);

            retiredPlayers.forEach(playerName => {
                const item = document.createElement('div');
                item.textContent = `• ${playerName} has retired`;
                item.style.marginLeft = '15px';
                item.style.color = '#666';
                retirementsDiv.appendChild(item);
            });
        }

        // Skill Development
        if (developedPlayers.length > 0) {
            const skillTitle = document.createElement('h5');
            skillTitle.textContent = 'Player Development:';
            skillTitle.style.color = '#17a2b8';
            skillDevDiv.appendChild(skillTitle);

            developedPlayers.forEach(dev => {
                const item = document.createElement('div');
                const changeText = dev.change > 0 ? `+${dev.change}` : `${dev.change}`;
                item.textContent = `• ${dev.name} ${dev.type} (${dev.oldSkill} → ${dev.newSkill})`;
                item.style.marginLeft = '15px';
                item.style.color = dev.type === 'improved' ? '#28a745' : '#666';
                skillDevDiv.appendChild(item);
            });
        }

        // Youth Academy
        if (promotedYouth.length > 0) {
            const youthTitle = document.createElement('h5');
            youthTitle.textContent = 'Youth Academy:';
            youthTitle.style.color = '#28a745';
            youthAcademyDiv.appendChild(youthTitle);

            promotedYouth.forEach(playerName => {
                const item = document.createElement('div');
                item.textContent = `• ${playerName} promoted from youth academy`;
                item.style.marginLeft = '15px';
                item.style.color = '#28a745';
                youthAcademyDiv.appendChild(item);
            });
        }
    }

    startNextSeason() {
        eventBus.emit('new_season_requested');
    }

    processMatchEvents(events) {
        events.forEach(event => {
            if (event.type === 'injury') {
                // Find player in squad
                const squad = gameRepository.getSquad();
                const playerIndex = squad.findIndex(p => p.id === event.player.id);

                if (playerIndex !== -1) {
                    let duration, fitnessLoss;
                    switch (event.injuryType) {
                        case 'Small bruise': duration = 2; fitnessLoss = 5; break;
                        case 'Muscle strain': duration = 2 + Math.floor(Math.random() * 3); fitnessLoss = 15; break;
                        case 'Ankle sprain': duration = 3 + Math.floor(Math.random() * 3); fitnessLoss = 25; break;
                        case 'Knee injury': duration = 3 + Math.floor(Math.random() * 6); fitnessLoss = 35; break;
                        default: duration = 2 + Math.floor(Math.random() * 3); fitnessLoss = 15; break;
                    }

                    const injuryData = {
                        type: event.injuryType,
                        duration: duration,
                        originalDuration: duration
                    };

                    // Apply immediate fitness loss
                    const currentFitness = squad[playerIndex].fitness;
                    const newFitness = Math.max(0, currentFitness - fitnessLoss);

                    gameRepository.updateSquadPlayer(playerIndex, {
                        injury: injuryData,
                        selected: false
                    });

                    gameRepository.updatePlayerFitness(playerIndex, newFitness);
                }
            }

            if (event.type === 'card') {
                // Find player in squad
                const squad = gameRepository.getSquad();
                const playerIndex = squad.findIndex(p => p.id === event.player.id);

                if (playerIndex !== -1) {
                    const player = squad[playerIndex];

                    if (event.cardType === 'red') {
                        const suspension = { matches: 3, type: 'red' };
                        gameRepository.updateSquadPlayer(playerIndex, {
                            suspension: suspension,
                            selected: false
                        });
                        console.log(`Applied red card suspension to player ID ${event.player.id}:`, suspension);
                    } else {
                        const currentYellows = player.yellowCards || 0;
                        const newYellows = currentYellows + 1;

                        let suspension = null;
                        if (newYellows >= 5) {
                            suspension = { matches: 1, type: 'yellow' };
                        }

                        gameRepository.updateSquadPlayer(playerIndex, {
                            yellowCards: newYellows,
                            suspension: suspension,
                            selected: suspension ? false : player.selected
                        });
                        console.log(`Applied yellow card to player ID ${event.player.id}: ${newYellows}/5 yellows${suspension ? ', suspended' : ''}`);
                    }
                }
                // If not found in squad, it's an opponent player - ignore
            }
        });
    }

    // Process injury and suspension countdown
    processInjuryAndSuspensionCountdown() {
        const squad = gameRepository.getSquad();
        const healedPlayers = [];
        const returnedPlayers = [];

        squad.forEach((player, index) => {
            // Process injuries
            if (player.injury && player.injury.duration > 0) {
                const medicalLevel = gameRepository.getFacilityLevel('medical');

                // Medical center gives chance for faster recovery
                const fastRecoveryChances = {
                    1: 0.0,   // Amateur: no fast recovery
                    2: 0.08,  // Professional: 8% chance for extra recovery
                    3: 0.15,  // International: 15% chance for extra recovery
                    4: 0.20   // World Class: 20% chance for extra recovery
                    // Amateur: Always 6 matches
                    // Professional: ~5.5 matches average
                    // International: ~5.1 matches average
                    // World Class: ~4.8 matches average
                };

                let recoveryDays = 1; // Base recovery per match

                // Check for bonus recovery
                if (Math.random() < fastRecoveryChances[medicalLevel]) {
                    recoveryDays = 2; // Double recovery this match
                }

                player.injury.duration = Math.max(0, player.injury.duration - recoveryDays);

                if (player.injury.duration <= 0) {
                    delete player.injury;
                    healedPlayers.push(player.name);
                }
            }

            // Process suspensions
            if (player.suspension && player.suspension.matches > 0) {
                player.suspension.matches--;
                if (player.suspension.matches <= 0) {
                    if (player.suspension.type === 'yellow') {
                        player.yellowCards = 0; // Reset yellow cards after serving ban
                    }
                    delete player.suspension;
                    returnedPlayers.push(player.name);
                }
            }
        });

        return { healedPlayers, returnedPlayers };
    }

    // Simulate to end of season
    simulateToSeasonEnd() {
        const session = gameRepository.getGameSession();
        let matchesSimulated = 0;

        while (!gameEngine.isSeasonComplete()) {
            const nextFixture = gameRepository.getNextFixture();
            if (!nextFixture) break;

            // Quick simulate player's match
            const homeScore = Math.floor(Math.random() * 4);
            const awayScore = Math.floor(Math.random() * 4);

            gameRepository.updateFixtureResult(nextFixture.matchNumber, homeScore, awayScore);
            gameEngine.updateLeagueTableFromResult(nextFixture.home, nextFixture.away, homeScore, awayScore);
            gameEngine.simulateAIMatches(nextFixture.round);

            matchesSimulated++;
        }

        // Update all displays
        uiController.refreshAll();

        // Check if season is complete and emit event if needed
        if (gameEngine.isSeasonComplete()) {
            eventBus.emit('season_completed');
        }

        Utils.showToast(`Simulated ${matchesSimulated} matches to end of season.`, "success");
    }

    // Update transfer market - replace some players each round
    updateTransferMarket() {
        const transferList = gameRepository.getTransferList();
        let playersChanged = 0;

        // Clear all existing "isNew" flags when a match is played
        transferList.forEach(player => {
            if (player.isNew) {
                delete player.isNew;
            }
        });

        // Check each player for potential replacement
        for (let i = transferList.length - 1; i >= 0; i--) {
            if (Math.random() < 0.08) { // 8% chance per player
                // Remove this player
                transferList.splice(i, 1);

                // Add new player
                const newPlayer = squadManager.generateRandomPlayer();
                newPlayer.isNew = true;
                transferList.push(newPlayer);
                playersChanged++;
            }
        }

        // Add new players if below 25 total
        const currentCount = transferList.length;
        if (currentCount < 25) {
            const slotsToFill = 25 - currentCount;
            for (let i = 0; i < slotsToFill; i++) {
                if (Math.random() < 0.15) { // 15% chance per empty slot
                    const newPlayer = squadManager.generateRandomPlayer();
                    newPlayer.isNew = true;
                    transferList.push(newPlayer);
                    playersChanged++;
                }
            }
        }

        if (playersChanged > 0) {
            gameRepository.setTransferList(transferList);

            eventBus.emit('transfer_market_updated', {
                playersChanged: playersChanged
            });

            Utils.showToast(`Transfer market updated - ${playersChanged} new player${playersChanged > 1 ? 's' : ''} available!`, "info");
        }
    }

    // Handle match completion - update squad and transfer market
    handleMatchCompletedEffects(matchData) {
        const { events } = matchData;

        try {
            // Process match events (injuries, cards)
            this.processMatchEvents(events || []);

            // Process injury and suspension countdown
            this.processInjuryAndSuspensionCountdown();

            // Update player fitness
            this.updatePlayerFitness();

            // Check if season is complete first
            const seasonComplete = gameEngine.isSeasonComplete();

            // Only update transfer market if season is not complete
            if (!seasonComplete) {
                this.updateTransferMarket();
            }

            // Emit squad changed event
            eventBus.emit('squad_fitness_changed', { source: 'match_completion' });

            // Emit season completed event if needed
            if (seasonComplete) {
                eventBus.emit('season_completed');
            }
        } catch (error) {
            console.error('Match effects processing failed:', error);
        }
    }

    // Handle season completion
    handleSeasonCompleted() {
        this.showSeasonComplete();
    }

    // Initialize event listeners for match controller
    initializeEventListeners() {
        eventBus.on('match_completed', (data) => this.handleMatchCompletedEffects(data));
        eventBus.on('season_completed', () => this.handleSeasonCompleted());

        // Single season end event
        eventBus.on('season_end_complete', (data) => this.handleSeasonEndComplete(data));
    }
}

// Create global instance
const matchController = new MatchController();