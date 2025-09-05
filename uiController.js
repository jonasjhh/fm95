class UIController {
    constructor() {
        this.currentTab = 'squad';
    }

    // Show match result
    showMatchResult(resultData) {
        Utils.toggleVisibility('match-result-display', true);
        document.getElementById('result-text').textContent = resultData.text;
        document.getElementById('result-score').textContent = resultData.score;

        // Add injuries and cards info if available
        let additionalInfo = '';

        // Process events using ID-based lookup
        if (resultData.events && resultData.events.length > 0) {
            const injuries = [];
            const cards = [];
            const goals = [];

            resultData.events.forEach(event => {
                const playerName = matchController.getPlayerNameById(event.player.id);

                if (event.type === 'injury') {
                    injuries.push(`${playerName} - ${event.injuryType} (${event.minute}')`);
                }

                if (event.type === 'card') {
                    const cardEmoji = event.cardType === 'red' ? '🔴' : '🟡';
                    cards.push(`${playerName} ${cardEmoji} ${event.cardType.toUpperCase()} (${event.minute}')`);
                }

                if (event.type === 'goal') {
                    goals.push(`${playerName} (${event.minute}')`);
                }
            });

            if (goals.length > 0) {
                additionalInfo += `\n⚽ Goals: ${goals.join(', ')}`;
            }

            if (injuries.length > 0) {
                additionalInfo += `\n🏥 Injuries: ${injuries.join(', ')}`;
            }

            if (cards.length > 0) {
                additionalInfo += `\n📋 Cards: ${cards.join(', ')}`;
            }

            if (resultData.possession) {
                additionalInfo += `\n📊 Possession: ${resultData.possession.home}% - ${resultData.possession.away}%`;
            }
        }

        let additionalElement = document.getElementById('match-additional-info');
        if (additionalInfo) { // Add additionalInfo to match-additional-info
            if (!additionalElement) {
                additionalElement = document.createElement('p');
                additionalElement.id = 'match-additional-info';
                additionalElement.style.fontSize = '12px';
                additionalElement.style.color = '#666';
                additionalElement.style.marginTop = '10px';
                additionalElement.style.whiteSpace = 'pre-line'; // Preserve line breaks
                document.getElementById('match-result-display').appendChild(additionalElement);
            }
            additionalElement.textContent = additionalInfo;
        } else { // Remove additional info if no injuries/cards
            if (additionalElement) {
                additionalElement.remove();
            }
        }


    }

    // Hide match result
    hideMatchResult() {
        Utils.toggleVisibility('match-result-display', false);
    }

    // Update game stats panel (basic stats only)
    updateGameStats() {
        const session = gameRepository.getGameSession();
        const teamsData = gameRepository.getTeamsData();

        document.getElementById('current-team-name').textContent = session.currentTeam || '';
        document.getElementById('current-division').textContent = teamsData[session.currentDivision]?.name || '';
        document.getElementById('current-season').textContent = `${session.currentSeason}/${(session.currentSeason + 1).toString().slice(-2)}`;
        document.getElementById('current-match').textContent = session.currentMatch || 1;

        // Update budget in stats panel
        const budgetElement = document.getElementById('budget');
        if (budgetElement) {
            budgetElement.textContent = gameRepository.getBudget().toLocaleString();
        }

        // Update league position
        const leagueTable = gameRepository.getDivisionLeagueTable(session.currentDivision);
        if (Array.isArray(leagueTable) && leagueTable.length > 0) {
            const playerTeam = leagueTable.find(team => team.teamId === session.selectedTeamId);
            const positionElement = document.getElementById('league-position');

            if (positionElement && playerTeam) {
                positionElement.textContent = `${playerTeam.position}/${leagueTable.length}`;
            }
        }
    }

    // Handle match completion - show result and coordinate updates
    handleMatchCompleted(matchData) {
        const { resultText, scoreText, events, possession } = matchData;

        // Show match result
        this.showMatchResult({
            text: resultText,
            score: scoreText,
            events: events,
            possession: possession
        });

        // Update basic game stats
        this.updateGameStats();
    }

    // Complete UI refresh - coordinate all tab controllers
    refreshAll() {
        // Check if we're in the game interface before updating
        const gameInterface = document.getElementById('game-interface');
        if (gameInterface && gameInterface.classList.contains('hidden')) {
            return; // Don't update if not in game
        }

        // Update basic game stats
        this.updateGameStats();

        // Update current active tab
        const currentTab = this.currentTab || 'squad';
        const controllers = {
            'squad': squadController,
            'tactics': tacticsController,
            'table': tableController,
            'fixtures': fixturesController,
            'transfers': transfersController,
            'facilities': facilitiesController,
            'finances': financesController
        };

        const controller = controllers[currentTab];
        if (controller && controller.updateDisplay) {
            controller.updateDisplay();
        }
    }

    initializeEventListeners() {
        // Only keep match-related events
        eventBus.on('match_completed', (data) => this.handleMatchCompleted(data));

        // Hide match result when game is loaded
        eventBus.on('game_loaded', () => this.hideMatchResult());
    }
}

// Create global instance
const uiController = new UIController();