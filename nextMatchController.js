// nextMatchController.js - Handles the Next Match tab interface

class NextMatchController {
    constructor() {
        this.isActive = false;
    }

    // Called when tab becomes active
    onTabActivated() {
        this.isActive = true;
        this.updateDisplay();
    }

    // Main display update method
    updateDisplay() {
        this.updateNextMatchDisplay();
    }

    // Update next match display
    updateNextMatchDisplay() {
        const session = gameRepository.getGameSession();
        const nextFixture = gameRepository.getNextFixture();

        // Update next match info
        if (nextFixture) {
            const isHome = nextFixture.home === session.selectedTeamId;
            const opponent = isHome ? nextFixture.awayTeam : nextFixture.homeTeam;
            const venue = isHome ? 'Home' : 'Away';

            document.getElementById('next-fixture').textContent =
                `Next Match: vs ${opponent} (${venue}) - Round ${nextFixture.round}`;

            // Show appropriate buttons
            document.getElementById('simulate-match-btn').style.display = 'inline-block';
            document.getElementById('play-next-match-btn').style.display = 'inline-block';
            document.getElementById('simulate-season-btn').style.display = 'inline-block';

            const startNewSeasonBtn = document.getElementById('start-new-season-btn');
            if (startNewSeasonBtn) {
                startNewSeasonBtn.style.display = 'none';
            }

            // Update scouting report
            this.updateScoutingReport(nextFixture, isHome);
        } else {
            // Season complete
            document.getElementById('next-fixture').textContent = 'Season Complete!';

            // Hide match buttons
            document.getElementById('simulate-match-btn').style.display = 'none';
            document.getElementById('play-next-match-btn').style.display = 'none';
            document.getElementById('simulate-season-btn').style.display = 'none';

            const startNewSeasonBtn = document.getElementById('start-new-season-btn');
            if (startNewSeasonBtn) {
                startNewSeasonBtn.style.display = 'inline-block';
            }

            // Hide scouting report
            this.hideScoutingReport();
        }
    }

    // Simulate next match (delegates to existing matchController)
    simulateMatch() {
        matchController.simulateMatch();
    }

    // Play next match (delegates to existing matchController)
    playNextMatch() {
        matchController.playNextMatch();
    }

    // Simulate to season end (delegates to existing matchController)
    simulateToSeasonEnd() {
        matchController.simulateToSeasonEnd();
    }

    // Start next season (delegates to existing matchController)
    startNextSeason() {
        matchController.startNextSeason();
    }

    // Handle match result display
    showMatchResult(resultData) {
        const resultDisplay = document.getElementById('match-result-display');
        const resultText = document.getElementById('result-text');
        const resultScore = document.getElementById('result-score');

        if (resultDisplay && resultText && resultScore) {
            resultText.textContent = resultData.text || '';
            resultScore.textContent = resultData.score || '';

            // Show result and hide it after a delay
            resultDisplay.classList.remove('hidden');
            resultDisplay.style.display = 'block';

            // Auto-hide after 5 seconds
            setTimeout(() => {
                resultDisplay.style.display = 'none';
                resultDisplay.classList.add('hidden');
            }, 5000);
        }
    }

    // Initialize event listeners
    initializeEventListeners() {
        // Listen for match completion to update next match info only
        eventBus.on('match_completed', (data) => {
            this.updateNextMatchDisplay();
        });

        // Listen for season and game state changes (only when active)
        eventBus.on(['season_completed', 'game_state_changed'], () => {
            if (this.isActive) {
                this.updateDisplay();
            }
        });

        // Listen for squad changes (always update scouting report, regardless of active tab)
        eventBus.on([
            'player_selection_changed',
            'formation_auto_selected',
            'squad_selection_cleared'
        ], () => {
            // Get current fixture data to update scouting report
            const session = gameRepository.getGameSession();
            const nextFixture = gameRepository.getNextFixture();

            if (nextFixture) {
                const isHome = nextFixture.home === session.selectedTeamId;
                this.updateScoutingReport(nextFixture, isHome);
            }
        });
    }

    // Update scouting report
    updateScoutingReport(nextFixture, isHome) {
        const session = gameRepository.getGameSession();
        const opponentTeamId = isHome ? nextFixture.away : nextFixture.home;
        const opponent = isHome ? nextFixture.awayTeam : nextFixture.homeTeam;
        const venue = isHome ? 'Home' : 'Away';

        // Get opponent team data
        const opponentTeam = gameRepository.getTeam(opponentTeamId, session.currentDivision);

        // Get opponent's league position
        const leagueTable = gameRepository.getDivisionLeagueTable(session.currentDivision);
        const opponentTableEntry = leagueTable.find(team => team.teamId === opponentTeamId);
        const leaguePosition = opponentTableEntry ? opponentTableEntry.position : 'Unknown';

        // Get opponent's preferred formation
        const formation = gameRepository.getTeamPreferredFormation(opponentTeamId) || '4-4-2';

        // Calculate team ratings based on player skills
        const opponentStartingXI = gameEngine.selectAIStartingEleven(opponentTeamId, session.currentDivision);
        const ratings = this.calculateTeamRatings({ players: opponentStartingXI });
        const ourRatings = this.calculateTeamRatings({ players: gameRepository.getSelectedPlayers() });

        // Update scouting report display
        document.getElementById('scout-opponent-name').textContent = opponent;
        document.getElementById('scout-venue').textContent = venue;
        document.getElementById('scout-league-position').textContent = `${leaguePosition}${this.getOrdinalSuffix(leaguePosition)}`;
        document.getElementById('scout-formation').textContent = formation;

        // Set ratings with colors and our comparison
        this.setRatingWithColor('scout-gk-rating', ratings.goalkeeper, ourRatings.goalkeeper, '#32CD32');
        this.setRatingWithColor('scout-def-rating', ratings.defense, ourRatings.defense, '#FF4500');
        this.setRatingWithColor('scout-mid-rating', ratings.midfield, ourRatings.midfield, '#1E90FF');
        this.setRatingWithColor('scout-att-rating', ratings.attack, ourRatings.attack, '#FFD700');

        // Show scouting report
        document.getElementById('scouting-report').style.display = 'block';
    }

    // Set rating with position color and our comparison
    // Set rating with position color and our comparison
    setRatingWithColor(elementId, opponentRating, ourRating, color) {
        const element = document.getElementById(elementId);
        if (element) {
            element.innerHTML = `
                <span style="color:${color}; text-shadow:1px 1px 2px rgba(0,0,0,0.5);">
                    <b>${opponentRating}</b> [${ourRating}]
                </span>
            `;
        }
    }

    // Hide scouting report
    hideScoutingReport() {
        const scoutingReport = document.getElementById('scouting-report');
        if (scoutingReport) {
            scoutingReport.style.display = 'none';
        }
    }

    // Calculate team ratings from player skills
    calculateTeamRatings(team) {
        if (!team || !team.players) {
            return {
                goalkeeper: 'N/A',
                defense: 'N/A',
                midfield: 'N/A',
                attack: 'N/A'
            };
        }

        const players = team.players;
        const gkRating = players.filter(p => p.position === 'GK').reduce((sum, player) => sum + player.skill, 0);
        const defRating = players.filter(p => p.position === 'DEF').reduce((sum, player) => sum + player.skill, 0);
        const midRating = players.filter(p => p.position === 'MID').reduce((sum, player) => sum + player.skill, 0);
        const attRating = players.filter(p => p.position === 'ATK').reduce((sum, player) => sum + player.skill, 0);

        return {
            goalkeeper: gkRating || 'N/A',
            defense: defRating || 'N/A',
            midfield: midRating || 'N/A',
            attack: attRating || 'N/A'
        };
    }

    // Get ordinal suffix for league position
    getOrdinalSuffix(number) {
        if (typeof number !== 'number') return '';

        const lastDigit = number % 10;
        const lastTwoDigits = number % 100;

        if (lastTwoDigits >= 11 && lastTwoDigits <= 13) {
            return 'th';
        }

        switch (lastDigit) {
            case 1: return 'st';
            case 2: return 'nd';
            case 3: return 'rd';
            default: return 'th';
        }
    }
}

// Create global instance
const nextMatchController = new NextMatchController();