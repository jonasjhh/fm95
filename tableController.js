class TableController {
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
        this.updateLeagueTable();
        this.updateDivisionButtons();
        this.updateSeasonBrowsingButtons();
    }

    // Update league table (moved from uiController.js)
    updateLeagueTable() {
        const tbody = document.getElementById('league-table-body');
        tbody.innerHTML = '';

        const currentViewingDivision = gameRepository.getCurrentViewingDivision();
        const viewingSeason = gameRepository.getViewingSeason();

        // Safety check - ensure we have a valid viewing season
        const currentSeason = gameRepository.getGameSession().currentSeason;
        if (!viewingSeason) {
            console.warn('No viewing season set, defaulting to current season');
            gameRepository.setViewingSeason(currentSeason);
        }

        const leagueTable = gameRepository.getViewingLeagueTable(currentViewingDivision);
        const session = gameRepository.getGameSession();

        console.log('Updating league table for division:', currentViewingDivision, 'season:', viewingSeason);
        console.log('League table data:', leagueTable);

        if (!Array.isArray(leagueTable)) {
            console.warn('League table is not an array:', leagueTable);
            // Try to fall back to current season data
            const fallbackTable = gameRepository.getDivisionLeagueTable(currentViewingDivision);
            if (Array.isArray(fallbackTable)) {
                console.log('Using fallback table data');
                this.renderLeagueTableRows(fallbackTable, currentViewingDivision, viewingSeason, session);
            } else {
                const row = tbody.insertRow();
                row.innerHTML = `<td colspan="10" style="text-align: center; font-style: italic;">No league data available</td>`;
            }
            return;
        }

        if (leagueTable.length === 0) {
            console.warn('League table is empty');
            const row = tbody.insertRow();
            row.innerHTML = `<td colspan="10" style="text-align: center; font-style: italic;">No league data available</td>`;
            return;
        }

        this.renderLeagueTableRows(leagueTable, currentViewingDivision, viewingSeason, session);
        this.updateDivisionButtons();
        this.updateSeasonBrowsingButtons();
    }

    // Render league table rows (moved from uiController.js)
    renderLeagueTableRows(leagueTable, currentViewingDivision, viewingSeason, session) {
        const tbody = document.getElementById('league-table-body');

        leagueTable.forEach((team, index) => {
            const row = tbody.insertRow();
            const seasonData = gameRepository.getSeasonData(viewingSeason);

            // Safe check for player team identification
            let isPlayerTeam = false;
            if (seasonData && viewingSeason === session.currentSeason) {
                isPlayerTeam = team.teamId === seasonData.playerTeamId &&
                    currentViewingDivision === seasonData.playerDivision;
            } else if (viewingSeason === session.currentSeason) {
                isPlayerTeam = team.teamId === session.selectedTeamId &&
                    currentViewingDivision === session.currentDivision;
            }

            let rowClass = '';
            if (isPlayerTeam) {
                rowClass = 'current-team';
            } else {
                // Apply promotion/relegation colors
                const promotionInfo = gameEngine.getPromotionRelegationInfo(currentViewingDivision);
                if (promotionInfo) {
                    if (index < promotionInfo.promotionSpots) {
                        rowClass = 'promotion';
                    } else if (index >= leagueTable.length - promotionInfo.relegationSpots) {
                        rowClass = 'relegation';
                    }
                }
            }

            row.className = rowClass;
            row.innerHTML = `
            <td class="league-position">${team.position}</td>
            <td style="padding: 2px;"><div class="clickable-team-name" onclick="tableController.showTeamSquad('${team.teamId}', ${currentViewingDivision})">${team.teamName}</div></td>
            <td>${team.played}</td>
            <td>${team.won}</td>
            <td>${team.drawn}</td>
            <td>${team.lost}</td>
            <td>${team.goalsFor}</td>
            <td>${team.goalsAgainst}</td>
            <td>${team.goalDifference >= 0 ? '+' : ''}${team.goalDifference}</td>
            <td>${team.points}</td>
        `;
        });
    }

    // Update division selection buttons (moved from uiController.js)
    updateDivisionButtons() {
        const currentViewing = gameRepository.getCurrentViewingDivision();
        const session = gameRepository.getGameSession();
        const teamsData = gameRepository.getTeamsData();

        // Update button states - make sure buttons exist first
        const divisionButtons = document.querySelectorAll('.division-btn');
        if (divisionButtons.length > 0) {
            divisionButtons.forEach(btn => {
                btn.classList.remove('active');
                if (parseInt(btn.dataset.division) === currentViewing) {
                    btn.classList.add('active');
                }
            });
        }

        // Update table title
        const tableTitle = document.getElementById('table-title');
        if (tableTitle) {
            const divisionName = teamsData[currentViewing]?.name || `Division ${currentViewing}`;
            tableTitle.textContent = `${divisionName} Table`;

            // Add indicator if viewing player's division
            if (currentViewing === session.currentDivision) {
                tableTitle.textContent += ' (Your Division)';
            }
        }
    }

    // Update season browsing buttons (moved from uiController.js)
    updateSeasonBrowsingButtons() {
        const availableSeasons = gameRepository.getAvailableSeasons();
        const currentViewing = gameRepository.getViewingSeason();
        const currentSeason = gameRepository.getGameSession().currentSeason;
        const currentViewingDivision = gameRepository.getCurrentViewingDivision();

        // Safety check - ensure we have valid data
        if (!availableSeasons || availableSeasons.length === 0) {
            console.warn('No available seasons found');
            return;
        }

        if (!currentViewing) {
            console.warn('No current viewing season, defaulting to current season');
            gameRepository.setViewingSeason(currentSeason);
            return;
        }

        // Update table title to show season
        const tableTitle = document.getElementById('table-title');
        if (tableTitle) {
            const teamsData = gameRepository.getTeamsData();
            const divisionName = teamsData[currentViewingDivision]?.name || `Division ${currentViewingDivision}`;

            if (currentViewing === currentSeason) {
                tableTitle.textContent = `${divisionName} Table`;
            } else {
                tableTitle.textContent = `${divisionName} Table (Season ${currentViewing}/${(currentViewing + 1).toString().slice(-2)})`;
            }
        }

        // Update navigation buttons
        const prevButton = document.getElementById('prev-season-btn');
        const nextButton = document.getElementById('next-season-btn');
        const seasonBrowserSpan = prevButton ? prevButton.nextElementSibling : null;

        if (prevButton && nextButton) {
            const hasHistory = availableSeasons.length > 1;

            // Always show the buttons and span
            prevButton.style.display = 'inline-block';
            nextButton.style.display = 'inline-block';
            if (seasonBrowserSpan && seasonBrowserSpan.textContent.includes('Season Browser')) {
                seasonBrowserSpan.style.display = 'inline';
            }

            if (!hasHistory) {
                // No history - disable both buttons and show informative text
                const prevButtonStyles = { disabled: true, style: { opacity: '0.5' } };
                Components.updateButton(prevButton, '← No Previous Seasons', prevButtonStyles);

                const nextButtonStyles = { disabled: true, style: { opacity: '0.5' } };
                Components.updateButton(nextButton, 'No Previous Seasons →', nextButtonStyles);
            } else {
                // Has history - normal navigation logic
                const currentIndex = availableSeasons.indexOf(currentViewing);

                // Previous season button (goes back in time)
                const isPrevDisabled = currentIndex >= availableSeasons.length - 1;
                const prevButtonStyles = { disabled: isPrevDisabled, style: { opacity: isPrevDisabled ? '0.5' : '1' } };
                Components.updateButton(prevButton, '← Previous Season', prevButtonStyles);

                // Next season button (goes forward in time)
                const isNextDisabled = currentIndex <= 0;
                const nextButtonStyles = { disabled: isNextDisabled, style: { opacity: isNextDisabled ? '0.5' : '1' } };
                const nextButtonText = currentIndex <= 0 ? 'Current Season →' : 'Next Season →';
                Components.updateButton(nextButton, nextButtonText, nextButtonStyles);
            }
        }
    }

    // Show division table (moved from gameEngine.js)
    showDivisionTable(divisionId) {
        gameRepository.setCurrentViewingDivision(parseInt(divisionId));
        this.updateLeagueTable();
        this.updateDivisionButtons();
    }

    // Browse to previous season
    browsePreviousSeason() {
        const availableSeasons = gameRepository.getAvailableSeasons();
        const currentViewing = gameRepository.getViewingSeason();
        const currentIndex = availableSeasons.indexOf(currentViewing);

        if (currentIndex < availableSeasons.length - 1) {
            const previousSeason = availableSeasons[currentIndex + 1];
            this.browseToSeason(previousSeason);
        } else {
            Utils.showToast('No earlier season available', 'info');
        }
    }

    // Browse to next season
    browseNextSeason() {
        const availableSeasons = gameRepository.getAvailableSeasons();
        const currentViewing = gameRepository.getViewingSeason();
        const currentIndex = availableSeasons.indexOf(currentViewing);

        if (currentIndex > 0) {
            const nextSeason = availableSeasons[currentIndex - 1];
            this.browseToSeason(nextSeason);
        } else {
            Utils.showToast('Already viewing current season', 'info');
        }
    }

    // Browse to specific season
    browseToSeason(season) {
        eventBus.emit('season_browse_requested', {
            targetSeason: season
        });
    }

    // Event Handlers

    // Handle league table changes (moved from uiController.js)
    handleLeagueTableChanged(tableData) {
        if (!this.isActive) return;
        this.updateLeagueTable();
    }

    // Handle viewing season change (moved from uiController.js)
    handleViewingSeasonChanged(seasonData) {
        if (!this.isActive) return;

        const { previousSeason, newSeason } = seasonData;

        // Update league table for new viewing season
        this.updateLeagueTable();

        // Update season browsing buttons
        this.updateSeasonBrowsingButtons();

        // Optional: Show which season we're now viewing
        if (newSeason !== gameRepository.getGameSession().currentSeason) {
            Utils.showToast(`Now viewing season ${newSeason}/${(newSeason + 1).toString().slice(-2)}`, 'info');
        }
    }

    // Show team squad inspection
    showTeamSquad(teamId, divisionId) {
        const session = gameRepository.getGameSession();

        // If clicking own team, go to squad tab instead
        if (teamId === session.selectedTeamId && divisionId === session.currentDivision) {
            appController.showTab('tactics');
            return;
        }

        // For other teams, show inspection modal
        const team = gameRepository.getTeam(teamId, divisionId);
        if (!team) {
            Utils.showToast('Team not found', 'error');
            return;
        }

        // Get AI team's selected starting XI
        const startingXI = gameEngine.selectAIStartingEleven(teamId, divisionId);
        if (!startingXI) {
            Utils.showToast('Could not load team squad', 'error');
            return;
        }

        this.displayTeamInspector(team, startingXI, divisionId);
    }

    // Display team inspector modal using template
    displayTeamInspector(team, startingXI, divisionId) {
        // Clone template
        const template = document.getElementById('team-inspector-template');
        const modal = template.content.cloneNode(true);

        // Set team name and show formation
        const formation = this.getTeamFormation(team.id, divisionId);
        modal.querySelector('.team-inspector-title').textContent = `${team.name} starting eleven (${formation})`;

        // Populate squad table
        const tbody = modal.querySelector('.team-inspector-squad-body');
        this.populateSquadTable(tbody, startingXI);

        // Populate formation
        const formationPitch = modal.querySelector('.team-inspector-formation-pitch');
        this.populateFormationPitch(formationPitch, startingXI);

        // Add event listeners
        const closeButton = modal.querySelector('.modal-close-btn');
        closeButton.onclick = () => this.closeTeamInspector();

        const overlay = modal.querySelector('.modal-overlay');
        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) {
                this.closeTeamInspector();
            }
        });

        // Add to page
        document.body.appendChild(modal);
    }

    // Populate squad table with data only
    populateSquadTable(tbody, startingXI) {
        // Sort starting XI by position for display
        const sortedXI = [...startingXI].sort((a, b) => {
            const posOrder = { 'GK': 0, 'DEF': 1, 'MID': 2, 'ATK': 3 };
            if (posOrder[a.position] !== posOrder[b.position]) {
                return posOrder[a.position] - posOrder[b.position];
            }
            return a.name.localeCompare(b.name);
        });

        sortedXI.forEach(player => {
            const row = document.createElement('tr');
            row.className = `squad-row ${player.position}`;

            row.innerHTML = `
            <td>${player.name}</td>
            <td>${player.position}</td>
            <td>${player.age}</td>
            <td>${player.skill}</td>
        `;
            tbody.appendChild(row);
        });
    }

    // Populate formation pitch with player positions
    populateFormationPitch(formationPitch, startingXI) {
        // Separate players by position
        const gk = startingXI.filter(p => p.position === 'GK');
        const def = startingXI.filter(p => p.position === 'DEF');
        const mid = startingXI.filter(p => p.position === 'MID');
        const att = startingXI.filter(p => p.position === 'ATK');

        // Create formation rows (attackers at top)
        const rows = [att, mid, def, gk];
        rows.forEach(positionPlayers => {
            if (positionPlayers.length > 0) {
                const row = document.createElement('div');
                row.style.margin = '15px 0';

                positionPlayers.forEach(player => {
                    const playerDiv = document.createElement('div');
                    playerDiv.className = 'position-player';
                    playerDiv.textContent = Utils.getLastName(player.name);
                    row.appendChild(playerDiv);
                });

                formationPitch.appendChild(row);
            }
        });
    }

    getTeamFormation(teamId) {
        const formation = gameRepository.getTeamPreferredFormation(teamId);
        return formation || '4-4-2';
    }

    // Close team inspector
    closeTeamInspector() {
        const overlay = document.querySelector('.modal-overlay');
        if (overlay) {
            overlay.remove();
        }
    }

    // Initialize event listeners
    initializeEventListeners() {
        // League table events
        eventBus.on('league_table_changed', (data) => this.handleLeagueTableChanged(data));
        eventBus.on('viewing_season_changed', (data) => this.handleViewingSeasonChanged(data));
    }
}

// Create global instance
const tableController = new TableController();