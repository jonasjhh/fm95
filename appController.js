// appController.js - Main Application Flow and Navigation

class AppController {
    constructor() {
        // Initialize app controller
    }

    initialize() {
        console.log('DOM loaded, starting initialization...');

        if (!this.ensureDependenciesLoaded()) {
            console.error('Dependencies not loaded');
            return;
        }

        // Initialize event listeners for all systems
        [
            this,
            gameRepository,
            uiController,
            gameEngine,
            matchController,
            squadManager,
            facilitiesController,
            squadController,
            editorController,
            tacticsController,
            nextMatchController,
            tableController,
            fixturesController,
            transfersController,
            financesController
        ].forEach(controller => controller.initializeEventListeners?.());

        document.getElementById('main-menu').classList.remove('hidden');
        document.getElementById('game-interface').classList.add('hidden');
        document.getElementById('team-selection').classList.add('hidden');
        document.getElementById('editor').classList.add('hidden');

        this.showTab('squad', false);

        console.log('Initialization complete');
    }

    // Menu system functions
    showTeamSelection() {
        Utils.toggleScreens(['team-selection'], ['main-menu', 'editor']);
        this.populateTeamSelection();
    }

    showEditor() {
        Utils.toggleScreens(
            ['editor', 'editor-team-selection'],   // show
            ['main-menu', 'team-selection', 'editor-team-edit'] // hide
        );
        editorController.populateTeamSelection();

    }

    returnToMainMenu() {
        const gameInterface = document.getElementById('game-interface');

        if (!gameInterface.classList.contains('hidden')) {
            this.saveGame('exit_save');
            this.resetGameState();
        }

        Utils.toggleScreens(
            ['main-menu'], // show
            ['game-interface', 'team-selection', 'editor', 'save-load-menu', 'match-simulation'] // hide
        );


        this.showTab('squad', false);
    }

    resetGameState() {
        gameRepository.setGameSession({
            selectedTeamId: null,
            currentDivision: 1,
            currentSeason: 1995,
            currentMatch: 1,
            budget: 0,
            currentTeam: null
        });

        // Clear squad and other game-specific data
        gameRepository.setSquad([]);
        gameRepository.setTransferList([]);
        gameRepository.setAllFixtures({});
        gameRepository.setAllLeagueTables({});

        // Reset teams data to original defaults
        gameRepository.resetTeamsData();

        console.log('Game state cleared');
    }

    // Team selection
    selectTeam(teamId, division, teamName) {
        gameRepository.setGameSession({
            selectedTeamId: teamId,
            currentDivision: parseInt(division),
            currentTeam: teamName
        });
        this.startGameWithTeam();
    }

    startGameWithTeam() {
        const session = gameRepository.getGameSession();
        if (!session.selectedTeamId) return;

        Utils.toggleScreens(['game-interface'], ['team-selection']);

        this.initializeGame();
    }

    // Game initialization
    initializeGame() {
        const session = gameRepository.getGameSession();
        const teamsData = gameRepository.getTeamsData();
        const currentDivisionTeams = gameRepository.getDivisionTeams(session.currentDivision);
        const playerTeam = gameRepository.getTeam(session.selectedTeamId, session.currentDivision);

        console.log(`Initializing game for division ${session.currentDivision}`);
        console.log(`Number of teams: ${currentDivisionTeams.length}`);

        // Set squad from player team
        gameRepository.setSquad(playerTeam.players);

        // Initialize facilities based on division
        facilitiesController.initializeFacilitiesForDivision(session.currentDivision);

        // Set budget based on division
        gameRepository.setBudgetForDivision(session.currentDivision);

        // Make sure all teams have enhanced player data
        gameRepository.populateEmptyTeams(session.currentDivision);

        // Use startNewSeason to set up fixtures, tables, and season logic
        gameEngine.startNewSeason();

        // Initialize season viewing to the season we're now playing
        const updatedSession = gameRepository.getGameSession();
        gameRepository.setViewingSeason(updatedSession.currentSeason);

        // Update UI
        document.getElementById('current-team-name').textContent = session.currentTeam;
        document.getElementById('current-division').textContent = teamsData[session.currentDivision].name;
        document.getElementById('current-season').textContent = `${updatedSession.currentSeason}/${(updatedSession.currentSeason + 1).toString().slice(-2)}`;

        transfersController.refreshTransferMarket();
        uiController.refreshAll();
    }

    showTab(tabName, fromMenu = true) {
        // Hide all tabs
        const tabs = document.querySelectorAll('.tab-content');
        tabs.forEach(tab => tab.style.display = 'none');

        // Show target tab
        const targetTab = document.getElementById(tabName + '-tab');
        if (!targetTab) {
            console.warn(`Tab not found: ${tabName}-tab`);
            Utils.showToast(`Could not switch to ${tabName} tab`, 'error');
            return;
        }

        targetTab.style.display = 'block';

        // Update menu states
        const menuItems = document.querySelectorAll('.menu-item');
        menuItems.forEach(item => {
            if (!item.textContent.includes('Main Menu')) {
                item.classList.remove('active');
            }
        });

        // Set active menu item
        if (fromMenu && event?.target) {
            event.target.classList.add('active');
        } else {
            menuItems.forEach(item => {
                if (item.textContent.toLowerCase().includes(tabName.toLowerCase())) {
                    item.classList.add('active');
                }
            });
        }

        // Store current tab
        this.currentTab = tabName;

        // Activate appropriate controller
        const controllers = {
            'squad': squadController,
            'tactics': tacticsController,
            'table': tableController,
            'match': nextMatchController,
            'fixtures': fixturesController,
            'transfers': transfersController,
            'facilities': facilitiesController,
            'finances': financesController
        };

        const controller = controllers[tabName];
        if (controller && controller.onTabActivated) {
            controller.onTabActivated();
        }
    }

    resetMenuStates() {
        // Clear all active menu states
        const menuItems = document.querySelectorAll('.menu-item');
        menuItems.forEach(item => {
            if (!item.textContent.includes('Main Menu')) {
                item.classList.remove('active');
            }
        });

        // Set squad tab as active using events
        eventBus.emit('tab_change_requested', {
            tabName: 'squad',
            fromMenu: false
        });
    }

    // Populate team selection screen
    populateTeamSelection() {
        // Make sure empty teams are populated first
        gameRepository.populateEmptyTeams();

        const divisionsContainer = document.getElementById('divisions-list');
        divisionsContainer.innerHTML = '';

        const teamsData = gameRepository.getTeamsData();

        Object.keys(teamsData).forEach(divNum => {
            const divSection = document.createElement('div');
            divSection.className = 'division-section';

            const title = document.createElement('div');
            title.className = 'division-title';
            title.textContent = teamsData[divNum].name;
            divSection.appendChild(title);

            const teamsGrid = document.createElement('div');
            teamsGrid.className = 'teams-grid';

            // Use current teams data (which may have been modified by editor)
            teamsData[divNum].teams.forEach(team => {
                const teamOption = document.createElement('div');
                teamOption.className = 'team-option';
                teamOption.textContent = team.name; // This will show the updated name
                teamOption.onclick = () => this.selectTeam(team.id, divNum, team.name);
                teamsGrid.appendChild(teamOption);
            });

            divSection.appendChild(teamsGrid);
            divisionsContainer.appendChild(divSection);
        });
    }

    // Dependency checking and initialization
    ensureDependenciesLoaded() {
        return typeof norwegianNameGenerator !== 'undefined' &&
            typeof DIVISIONS !== 'undefined' &&
            typeof gameRepository !== 'undefined';
    }

    // Initialize empty teams after dependencies are ready
    async initializeEmptyTeams() {
        await this.ensureDependenciesLoaded();
        gameRepository.populateEmptyTeams();
    }

    // Save current game state
    saveGame(slotName = 'autosave') {
        const session = gameRepository.getGameSession();

        // Emit save request with all necessary data
        eventBus.emit('game_save_requested', {
            slotName: slotName,
            teamName: session.currentTeam,
            division: session.currentDivision,
            season: session.currentSeason,
            currentMatch: session.currentMatch
        });
    }

    loadGame(slotName = 'autosave') {
        // Emit load request
        eventBus.emit('game_load_requested', {
            slotName: slotName
        });
    }

    handleGameLoaded(loadData) {
        const { gameState } = loadData;

        // Internal validation and error handling
        if (!this.ensureDependenciesLoaded()) {
            Utils.showToast('Load failed: Dependencies not ready', "error");
            return; // Exit early, no event emitted
        }

        try {
            // Switch to game interface
            Utils.toggleScreens(
                ['game-interface'], // Show
                ['main-menu', 'save-load-menu', 'team-selection', 'editor'] // Hide
            );


            // Make sure empty teams are populated if needed
            gameRepository.populateEmptyTeams();

            // Set current viewing division to player's division
            gameRepository.setCurrentViewingDivision(gameState.currentDivision);

            // Initialize transfer market if empty
            const transferList = gameRepository.getTransferList();
            if (!transferList || transferList.length === 0) {
                transfersController.refreshTransferMarket();
            }

            // Set active tab to squad
            this.showTab('squad', false);
            this.resetMenuStates();

            // Success - emit event for UI updates
            uiController.refreshAll();
        } catch (error) {
            // Handle error internally - no event emission
            Utils.showToast(`Game restoration failed: ${error.message}`, "error");
            console.error('Game restoration failed:', error);
        }
    }

    // Get list of available saves
    getSaveList() {
        const saves = [];
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && key.startsWith('fm95_save_')) {
                try {
                    const saveData = JSON.parse(localStorage.getItem(key));
                    const slotName = key.replace('fm95_save_', '');
                    saves.push({
                        slotName: slotName,
                        teamName: saveData.teamName,
                        division: saveData.division,
                        season: saveData.season,
                        currentMatch: saveData.currentMatch || 1,
                        saveDate: new Date(saveData.saveDate).toLocaleString()
                    });
                } catch (error) {
                    console.error('Invalid save data:', key);
                }
            }
        }
        return saves.sort((a, b) => new Date(b.saveDate) - new Date(a.saveDate));
    }

    // Delete a save
    deleteSave(slotName) {
        localStorage.removeItem(`fm95_save_${slotName}`);
        Utils.showToast(`Save "${slotName}" deleted!`, "info");
        return true;
    }

    // Auto-save functionality
    autoSave() {
        // Only auto-save if we're actually in a game
        const session = gameRepository.getGameSession();
        if (session.selectedTeamId) {
            this.saveGame('autosave');
        }
    }

    // Show save/load menu
    showSaveLoadMenu() {
        Utils.toggleScreens(['save-load-menu'], ['main-menu']);
        this.refreshSaveList();
    }

    // Quick save to slot 1
    quickSave() {
        const session = gameRepository.getGameSession();
        if (!session.selectedTeamId) {
            Utils.showToast('No game in progress!', "error");
            return;
        }
        this.saveGame('quicksave');
    }

    // Quick load from slot 1
    quickLoad() {
        this.loadGame('quicksave');
    }

    // Refresh the save list display
    refreshSaveList() {
        const saveListContainer = document.getElementById('save-list');
        if (!saveListContainer) return;

        const saves = this.getSaveList();
        saveListContainer.innerHTML = '';

        if (saves.length === 0) {
            saveListContainer.innerHTML = '<p style="color: #666; font-style: italic;">No saved games found</p>';
            return;
        }

        saves.forEach(save => {
            const saveDiv = document.createElement('div');
            saveDiv.style.cssText = 'margin: 5px 0; padding: 8px; border: 1px outset #c0c0c0; background: #fff; display: flex; justify-content: space-between; align-items: center;';

            const infoDiv = document.createElement('div');
            const saveTypeDisplay = save.slotName === 'autosave' ? 'AUTOSAVE' :
                save.slotName === 'quicksave' ? 'QUICKSAVE' :
                    save.slotName.toUpperCase();
            infoDiv.innerHTML = `
                <strong>${saveTypeDisplay}</strong> - ${save.teamName || 'Unknown Team'}<br>
                <small>Season ${save.season} Round ${save.currentMatch} - Division ${save.division} - Saved: ${save.saveDate}</small>
            `;

            const buttonsDiv = document.createElement('div');

            buttonsDiv.appendChild(Components.createButton('Load', () => appController.loadGame(save.slotName), { backgroundColor: '#87CEEB' }));
            buttonsDiv.appendChild(Components.createButton('Delete', () => { appController.deleteSave(save.slotName); appController.refreshSaveList(); }, { backgroundColor: '#ffcccc' }));

            saveDiv.appendChild(infoDiv);
            saveDiv.appendChild(buttonsDiv);
            saveListContainer.appendChild(saveDiv);
        });
    }

    // Update the existing initializeEventListeners method:
    initializeEventListeners() {
        eventBus.on('game_loaded', (data) => this.handleGameLoaded(data));
    }

}

// Create global instance
const appController = new AppController();

// Initialize on page load - show main menu
document.addEventListener('DOMContentLoaded', function () {
    appController.initialize();
});