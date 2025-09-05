class FixturesController {
    constructor() {
        this.isActive = false;
        this.showingAllUpcoming = false;
        this.showingAllResults = false;
    }

    // Called when tab becomes active
    onTabActivated() {
        this.isActive = true;
        this.updateDisplay();
    }

    // Main display update method
    updateDisplay() {
        this.updateFixturesDisplay();
    }

    // Update fixtures display (moved from uiController.js)
    updateFixturesDisplay() {
        const session = gameRepository.getGameSession();
        const nextFixture = gameRepository.getNextFixture();

        // Update next match info
        if (nextFixture) {
            const isHome = nextFixture.home === session.selectedTeamId;
            const opponent = isHome ? nextFixture.awayTeam : nextFixture.homeTeam;
            const venue = isHome ? 'Home' : 'Away';

            document.getElementById('next-fixture').textContent =
                `Next Match: vs ${opponent} (${venue}) - Round ${nextFixture.round}`;

            document.getElementById('play-next-match-btn').textContent = '▶ Play Match';
            document.getElementById('play-next-match-btn').style.display = 'inline-block';

            const startNewSeasonBtn = document.getElementById('start-new-season-btn');
            if (startNewSeasonBtn) {
                startNewSeasonBtn.style.display = 'none';
            }
        } else {
            document.getElementById('next-fixture').textContent = 'Season Complete!';
            document.getElementById('play-next-match-btn').style.display = 'none';

            const startNewSeasonBtn = document.getElementById('start-new-season-btn');
            if (startNewSeasonBtn) {
                startNewSeasonBtn.style.display = 'inline-block';
            }
        }

        // Check button state and show appropriate fixtures
        const upcomingButton = document.getElementById('show-all-upcoming-btn');
        if (upcomingButton && upcomingButton.textContent.includes('Hide')) {
            this.showAllRemainingFixtures();
        } else {
            this.showNextRoundFixtures();
        }

        // Check button state and show appropriate results
        const resultsButton = document.getElementById('show-all-results-btn');
        if (resultsButton && resultsButton.textContent.includes('Hide')) {
            this.showAllSeasonResults();
        } else {
            this.showLastRoundResults();
        }
    }

    // Toggle showing all upcoming fixtures (moved from uiController.js)
    toggleAllUpcomingFixtures() {
        const button = document.getElementById('show-all-upcoming-btn');
        const tbody = document.getElementById('upcoming-fixtures');
        const isShowingAll = button.textContent.includes('Hide');

        tbody.innerHTML = ''; // Clear current content

        if (isShowingAll) {
            // Show only next round
            button.textContent = 'Show All Remaining Fixtures';
            this.showingAllUpcoming = false;
            this.showNextRoundFixtures();
        } else {
            // Show all remaining fixtures
            button.textContent = 'Hide All Fixtures';
            this.showingAllUpcoming = true;
            this.showAllRemainingFixtures();
        }
    }

    // Toggle showing all results (moved from uiController.js)
    toggleAllResults() {
        const button = document.getElementById('show-all-results-btn');
        const tbody = document.getElementById('last-round-results');
        const isShowingAll = button.textContent.includes('Hide');

        tbody.innerHTML = ''; // Clear current content

        if (isShowingAll) {
            // Show only last round
            button.textContent = 'Show All Season Results';
            this.showingAllResults = false;
            this.showLastRoundResults();
        } else {
            // Show all results
            button.textContent = 'Hide All Results';
            this.showingAllResults = true;
            this.showAllSeasonResults();
        }
    }

    // Show next round fixtures only (moved from uiController.js)
    showNextRoundFixtures() {
        const session = gameRepository.getGameSession();
        const currentDivision = session.currentDivision;
        const nextFixture = gameRepository.getNextFixture();
        const tbody = document.getElementById('upcoming-fixtures');
        tbody.innerHTML = ''; // Clear table first

        if (nextFixture) {
            const divisionFixtures = gameRepository.getDivisionFixtures(session.currentDivision);
            const nextRoundFixtures = divisionFixtures.filter(f => f.round === nextFixture.round && !f.played);

            nextRoundFixtures.forEach(fixture => {
                const row = tbody.insertRow();
                const isPlayerMatch = fixture.home === session.selectedTeamId || fixture.away === session.selectedTeamId;

                if (isPlayerMatch) {
                    row.style.backgroundColor = '#e6f3ff';
                    row.style.fontWeight = 'bold';
                }


                row.innerHTML = `
                    <td>Round ${fixture.round}</td>
                    <td><span class="clickable-team-name" onclick="tableController.showTeamSquad('${fixture.home}', ${currentDivision})">${fixture.homeTeam}</span></td>
                    <td><span class="clickable-team-name" onclick="tableController.showTeamSquad('${fixture.away}', ${currentDivision})">${fixture.awayTeam}</span></td>
                `;
            });
        } else {
            const row = tbody.insertRow();
            row.innerHTML = `<td colspan="3" style="text-align: center; font-style: italic;">Season Complete</td>`;
        }
    }

    // Show all remaining fixtures (moved from uiController.js)
    showAllRemainingFixtures() {
        const session = gameRepository.getGameSession();
        const currentDivision = session.currentDivision;
        const tbody = document.getElementById('upcoming-fixtures');
        tbody.innerHTML = ''; // Clear table first
        const divisionFixtures = gameRepository.getDivisionFixtures(session.currentDivision);
        const remainingFixtures = divisionFixtures.filter(f => !f.played);

        if (remainingFixtures.length > 0) {
            remainingFixtures.forEach(fixture => {
                const row = tbody.insertRow();
                const isPlayerMatch = fixture.home === session.selectedTeamId || fixture.away === session.selectedTeamId;

                if (isPlayerMatch) {
                    row.style.backgroundColor = '#e6f3ff';
                    row.style.fontWeight = 'bold';
                }

                row.innerHTML = `
                    <td>Round ${fixture.round}</td>
                    <td><span class="clickable-team-name" onclick="tableController.showTeamSquad('${fixture.home}', ${currentDivision})">${fixture.homeTeam}</span></td>
                    <td><span class="clickable-team-name" onclick="tableController.showTeamSquad('${fixture.away}', ${currentDivision})">${fixture.awayTeam}</span></td>
                `;
            });
        } else {
            const row = tbody.insertRow();
            row.innerHTML = `<td colspan="3" style="text-align: center; font-style: italic;">Season Complete</td>`;
        }
    }

    // Show last round results only (moved from uiController.js)
    showLastRoundResults() {
        const session = gameRepository.getGameSession();
        const tbody = document.getElementById('last-round-results');
        tbody.innerHTML = ''; // Clear table first
        const divisionFixtures = gameRepository.getDivisionFixtures(session.currentDivision);
        const playedFixtures = divisionFixtures.filter(f => f.played);

        if (playedFixtures.length > 0) {
            const lastCompletedRound = Math.max(...playedFixtures.map(f => f.round));
            const lastRoundResults = playedFixtures.filter(f => f.round === lastCompletedRound);

            lastRoundResults.forEach(result => {
                const row = tbody.insertRow();
                const isPlayerMatch = result.home === session.selectedTeamId || result.away === session.selectedTeamId;

                if (isPlayerMatch) {
                    row.style.fontWeight = 'bold';
                    const isHome = result.home === session.selectedTeamId;
                    const playerScore = isHome ? result.homeScore : result.awayScore;
                    const opponentScore = isHome ? result.awayScore : result.homeScore;

                    if (playerScore > opponentScore) {
                        row.style.backgroundColor = '#90EE90'; // Green for win
                    } else if (playerScore < opponentScore) {
                        row.style.backgroundColor = '#FFB6C1'; // Red for loss
                    } else {
                        row.style.backgroundColor = '#FFD700'; // Yellow for draw
                    }
                }

                row.innerHTML = `
                <td>Round ${result.round}</td>
                <td>${result.homeTeam}</td>
                <td>${result.awayTeam}</td>
                <td>${result.homeScore} - ${result.awayScore}</td>
            `;
            });
        } else {
            const row = tbody.insertRow();
            row.innerHTML = `<td colspan="4" style="text-align: center; font-style: italic;">No rounds completed yet</td>`;
        }
    }

    // Show all season results (moved from uiController.js)
    showAllSeasonResults() {
        const session = gameRepository.getGameSession();
        const tbody = document.getElementById('last-round-results');
        tbody.innerHTML = ''; // Clear table first
        const divisionFixtures = gameRepository.getDivisionFixtures(session.currentDivision);
        const playedFixtures = divisionFixtures.filter(f => f.played);

        if (playedFixtures.length > 0) {
            playedFixtures.forEach(result => {
                const row = tbody.insertRow();
                const isPlayerMatch = result.home === session.selectedTeamId || result.away === session.selectedTeamId;

                if (isPlayerMatch) {
                    row.style.fontWeight = 'bold';
                    const isHome = result.home === session.selectedTeamId;
                    const playerScore = isHome ? result.homeScore : result.awayScore;
                    const opponentScore = isHome ? result.awayScore : result.homeScore;

                    if (playerScore > opponentScore) {
                        row.style.backgroundColor = '#90EE90'; // Green for win
                    } else if (playerScore < opponentScore) {
                        row.style.backgroundColor = '#FFB6C1'; // Red for loss
                    } else {
                        row.style.backgroundColor = '#FFD700'; // Yellow for draw
                    }
                }

                row.innerHTML = `
                <td>Round ${result.round}</td>
                <td>${result.homeTeam}</td>
                <td>${result.awayTeam}</td>
                <td>${result.homeScore} - ${result.awayScore}</td>
            `;
            });
        } else {
            const row = tbody.insertRow();
            row.innerHTML = `<td colspan="4" style="text-align: center; font-style: italic;">No rounds completed yet</td>`;
        }
    }

    // Get season statistics
    getSeasonStats() {
        const session = gameRepository.getGameSession();
        const fixtures = gameRepository.getDivisionFixtures(session.currentDivision);
        const playedFixtures = fixtures.filter(f => f.played);
        const playerFixtures = fixtures.filter(f => f.home === session.selectedTeamId || f.away === session.selectedTeamId);
        const playerPlayedFixtures = playerFixtures.filter(f => f.played);

        return {
            totalFixtures: fixtures.length,
            playedFixtures: playedFixtures.length,
            remainingFixtures: fixtures.length - playedFixtures.length,
            completionPercentage: Math.round((playedFixtures.length / fixtures.length) * 100),
            currentRound: playedFixtures.length > 0 ? Math.max(...playedFixtures.map(f => f.round)) : 0,
            playerMatchesPlayed: playerPlayedFixtures.length,
            playerMatchesRemaining: playerFixtures.length - playerPlayedFixtures.length
        };
    }

    handleFixtureUpdated(fixtureData) {
        if (!this.isActive) return;
        this.updateFixturesDisplay();
    }

    handleFixturesChanged(fixtureData) {
        if (!this.isActive) return;
        this.updateFixturesDisplay();
    }

    // Handle new season starting
    handleNewSeason() {
        if (!this.isActive) return;

        // Reset button states for new season
        this.showingAllUpcoming = false;
        this.showingAllResults = false;

        // Refresh the fixtures display
        this.updateFixturesDisplay();
    }

    // Initialize event listeners
    initializeEventListeners() {
        // Fixture events
        eventBus.on('fixture_updated', (data) => this.handleFixtureUpdated(data));
        eventBus.on('fixtures_changed', (data) => this.handleFixturesChanged(data));

        // Season events
        eventBus.on('season_end_complete', () => this.handleNewSeason());
    }
}

// Create global instance
const fixturesController = new FixturesController();