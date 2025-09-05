// editorController.js - Team and Player Editor Functionality

class EditorController {
    constructor() {
        // Initialize editor controller
    }

    // Populate editor team selection screen
    populateTeamSelection() {
        // Make sure empty teams are populated first
        gameRepository.populateEmptyTeams();

        const divisionsContainer = document.getElementById('editor-divisions-list');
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
                teamOption.onclick = () => this.selectTeamForEditing(team.id, divNum, team.name);
                teamsGrid.appendChild(teamOption);
            });

            divSection.appendChild(teamsGrid);
            divisionsContainer.appendChild(divSection);
        });
    }

    // Select team for editing
    selectTeamForEditing(teamId, division, teamName) {
        gameRepository.setEditorSelection(teamId, parseInt(division));
        this.editSelectedTeam();
    }

    // Show team editing interface
    editSelectedTeam() {
        const { teamId, divisionId } = gameRepository.getEditorSelection();
        if (!teamId) return;

        // Emit editor populate request instead of direct call
        eventBus.emit('editor_populate_requested', {
            teamId: teamId,
            divisionId: divisionId
        });
    }

    // Go back to team selection from editing
    backToTeamSelection() {
        const formData = this.collectEditorFormData();
        eventBus.emit('editor_save_requested', formData);
    }

    // Populate the team editor interface
    populateTeamEditor() {
        const { teamId, divisionId } = gameRepository.getEditorSelection();
        if (!teamId) {
            Utils.showToast('No team selected for editing', 'error');
            return;
        }

        const team = gameRepository.getTeam(teamId, divisionId);
        if (!team) {
            Utils.showToast('Selected team not found', 'error');
            return;
        }

        this.buildTeamEditorUI(team, divisionId);
    }

    // Save all team and player changes
    saveTeamChanges() {
        let changesSaved = 0;
        let errors = [];

        // Handle text and number inputs
        document.querySelectorAll('#editor-content .editable-input').forEach(input => {
            const teamId = input.dataset.teamId;
            const division = parseInt(input.dataset.division);
            const playerIndex = input.dataset.playerIndex;
            const field = input.dataset.field;

            try {
                if (playerIndex !== undefined) {
                    const updates = {};
                    if (field === 'name') {
                        if (input.value.trim() === '') {
                            errors.push('Player names cannot be empty');
                            return;
                        }
                        updates.name = input.value.trim();
                    } else if (field === 'age') {
                        const age = parseInt(input.value);
                        if (isNaN(age) || age < 16 || age > 45) {
                            errors.push('Age must be between 16 and 45');
                            return;
                        }
                        updates.age = age;
                    } else if (field === 'skill') {
                        const skill = parseInt(input.value);
                        if (isNaN(skill) || skill < 1 || skill > 99) {
                            errors.push('Skill must be between 1 and 99');
                            return;
                        }
                        updates.skill = skill;
                    } else if (field === 'value') {
                        const value = parseInt(input.value);
                        if (isNaN(value) || value < 0) {
                            errors.push('Value must be a positive number');
                            return;
                        }
                        updates.value = value;
                    }

                    gameRepository.updatePlayer(teamId, division, parseInt(playerIndex), updates);
                    changesSaved++;
                } else if (field === 'teamName') {
                    if (input.value.trim() === '') {
                        errors.push('Team names cannot be empty');
                        return;
                    }
                    gameRepository.updateTeamName(teamId, division, input.value.trim());
                    changesSaved++;
                }
            } catch (error) {
                errors.push(`Failed to save ${field}: ${error.message}`);
            }
        });

        // Handle position radio buttons
        document.querySelectorAll('#editor-content input[type="radio"]:checked').forEach(radio => {
            const teamId = radio.dataset.teamId;
            const division = parseInt(radio.dataset.division);
            const playerIndex = parseInt(radio.dataset.playerIndex);
            const field = radio.dataset.field;

            if (field === 'position') {
                try {
                    gameRepository.updatePlayer(teamId, division, playerIndex, { position: radio.value });
                    changesSaved++;
                } catch (error) {
                    errors.push(`Failed to save position: ${error.message}`);
                }
            }
        });

        // Sync squad if editing current team
        gameRepository.syncSquadWithTeamData();

        // Update squad display if in game
        const gameInterface = document.getElementById('game-interface');
        if (gameInterface && !gameInterface.classList.contains('hidden')) {
            if (typeof uiController !== 'undefined' && uiController.updateSquadDisplay) {
                uiController.updateSquadDisplay();
            }
        }

        // Show feedback to user
        if (errors.length > 0) {
            Utils.showToast(`Errors: ${errors.join(', ')}`, 'error');
            console.error('Editor save errors:', errors);
        } else if (changesSaved > 0) {
            Utils.showToast(`${changesSaved} changes saved successfully`, 'success');
        }
    }

    // Collect all editor form data into structured format
    collectEditorFormData() {
        const formData = {
            teamChanges: [],
            playerChanges: [],
            errors: []
        };

        // Handle text and number inputs
        document.querySelectorAll('#editor-content .editable-input').forEach(input => {
            const teamId = input.dataset.teamId;
            const division = parseInt(input.dataset.division);
            const playerIndex = input.dataset.playerIndex;
            const field = input.dataset.field;

            try {
                if (playerIndex !== undefined) {
                    // Player changes
                    const change = {
                        teamId: teamId,
                        division: division,
                        playerIndex: parseInt(playerIndex),
                        field: field,
                        value: input.value.trim()
                    };

                    // Validate the change
                    if (field === 'name' && change.value === '') {
                        formData.errors.push('Player names cannot be empty');
                        return;
                    } else if (field === 'age') {
                        const age = parseInt(change.value);
                        if (isNaN(age) || age < 16 || age > 45) {
                            formData.errors.push('Age must be between 16 and 45');
                            return;
                        }
                        change.value = age;
                    } else if (field === 'skill') {
                        const skill = parseInt(change.value);
                        if (isNaN(skill) || skill < 1 || skill > 99) {
                            formData.errors.push('Skill must be between 1 and 99');
                            return;
                        }
                        change.value = skill;
                    } else if (field === 'value') {
                        const value = parseInt(change.value);
                        if (isNaN(value) || value < 0) {
                            formData.errors.push('Value must be a positive number');
                            return;
                        }
                        change.value = value;
                    }

                    formData.playerChanges.push(change);
                } else if (field === 'teamName') {
                    // Team name changes
                    if (input.value.trim() === '') {
                        formData.errors.push('Team names cannot be empty');
                        return;
                    }
                    formData.teamChanges.push({
                        teamId: teamId,
                        division: division,
                        field: field,
                        value: input.value.trim()
                    });
                }
            } catch (error) {
                formData.errors.push(`Failed to process ${field}: ${error.message}`);
            }
        });

        // Handle position radio buttons
        document.querySelectorAll('#editor-content input[type="radio"]:checked').forEach(radio => {
            const teamId = radio.dataset.teamId;
            const division = parseInt(radio.dataset.division);
            const playerIndex = parseInt(radio.dataset.playerIndex);
            const field = radio.dataset.field;

            if (field === 'position') {
                formData.playerChanges.push({
                    teamId: teamId,
                    division: division,
                    playerIndex: playerIndex,
                    field: field,
                    value: radio.value
                });
            }
        });

        return formData;
    }

    applyFormDataChanges(formData) {
        // Process team changes
        formData.teamChanges.forEach(change => {
            if (change.field === 'teamName') {
                gameRepository.updateTeamName(change.teamId, change.division, change.value);
            }
        });

        // Process player changes
        formData.playerChanges.forEach(change => {
            const updates = {};
            updates[change.field] = change.value;
            gameRepository.updatePlayer(change.teamId, change.division, change.playerIndex, updates);
        });

        // Sync squad if editing current team
        gameRepository.syncSquadWithTeamData();
    }

    // Generate new player for a team
    generateNewPlayer(teamId, divisionId, position = null) {
        // Save any pending changes before adding player
        const formData = this.collectEditorFormData();
        if (formData.errors.length === 0) {
            // Apply the changes immediately
            this.applyFormDataChanges(formData);
        }

        eventBus.emit('editor_player_generation_requested', {
            teamId: teamId,
            divisionId: divisionId,
            position: position
        });
    }

    // Remove player from team
    removePlayer(teamId, divisionId, playerIndex) {
        // Save any pending changes before removing player
        const formData = this.collectEditorFormData();
        if (formData.errors.length === 0) {
            // Apply the changes immediately
            this.applyFormDataChanges(formData);
        }

        eventBus.emit('editor_player_removal_requested', {
            teamId: teamId,
            divisionId: divisionId,
            playerIndex: playerIndex
        });
    }

    // Export team data (for backup/sharing)
    exportTeamData(teamId, divisionId) {
        const team = gameRepository.getTeam(teamId, divisionId);
        if (team) {
            const exportData = {
                name: team.name,
                players: team.players,
                exportDate: new Date().toISOString()
            };

            const dataStr = JSON.stringify(exportData, null, 2);
            const dataBlob = new Blob([dataStr], { type: 'application/json' });
            const url = URL.createObjectURL(dataBlob);

            const link = document.createElement('a');
            link.href = url;
            link.download = `${team.name.replace(/\s+/g, '_')}_export.json`;
            link.click();

            URL.revokeObjectURL(url);
        }
    }

    // Handle successful editor save
    handleEditorSaved() {
        // Show team selection, hide team edit
        Utils.toggleScreens(['editor-team-selection'], ['editor-team-edit']);

        // Clear selection
        gameRepository.clearEditorSelection();

        // Repopulate the team list to show any saved changes
        this.populateTeamSelection();

        // Remove visual selection
        document.querySelectorAll('#editor-divisions-list .team-option').forEach(option => {
            option.classList.remove('selected');
        });
    }

    handleEditorPopulated(populateData) {
        const { team, divisionId } = populateData;

        // Hide team selection, show team edit
        Utils.toggleScreens(['editor-team-edit'], ['editor-team-selection']);

        // Build the team editor UI directly - don't call populateTeamEditor
        this.buildTeamEditorUI(team, divisionId);
    }

    // Handle successful player generation
    handlePlayerGenerated(generationData) {
        const { playerName } = generationData;

        // Refresh the editor
        this.populateTeamEditor();
        Utils.showToast(`${playerName} added to team`, 'success');
    }

    // Handle successful player removal
    handlePlayerRemoved(removalData) {
        const { playerName } = removalData;

        // Refresh the editor
        this.populateTeamEditor();
        Utils.showToast(`${playerName} removed from team`, 'success');
    }

    buildTeamEditorUI(team, divisionId) {
        const editorContent = document.getElementById('editor-content');
        editorContent.innerHTML = '';

        // Team name editor
        const teamSection = document.createElement('div');
        teamSection.style.marginBottom = '20px';
        teamSection.style.border = '2px inset #c0c0c0';
        teamSection.style.padding = '15px';
        teamSection.style.background = '#f0f0f0';

        const teamTitle = document.createElement('h3');
        teamTitle.textContent = 'Team Name';
        teamSection.appendChild(teamTitle);

        const teamNameInput = document.createElement('input');
        teamNameInput.className = 'editable-input';
        teamNameInput.value = team.name;
        teamNameInput.style.fontWeight = 'bold';
        teamNameInput.style.fontSize = '16px';
        teamNameInput.style.width = '300px';
        teamNameInput.dataset.teamId = team.id;
        teamNameInput.dataset.division = divisionId;
        teamNameInput.dataset.field = 'teamName';

        teamSection.appendChild(teamNameInput);
        editorContent.appendChild(teamSection);

        // Players editor
        const playersSection = document.createElement('div');
        playersSection.style.border = '2px inset #c0c0c0';
        playersSection.style.padding = '15px';
        playersSection.style.background = '#f8f8f8';

        const playersTitle = document.createElement('h3');
        playersTitle.textContent = 'Players';
        playersSection.appendChild(playersTitle);

        // List all players
        team.players.forEach((player, playerIndex) => {
            const playerDiv = document.createElement('div');
            playerDiv.style.marginBottom = '8px';
            playerDiv.style.display = 'flex';
            playerDiv.style.alignItems = 'center';
            playerDiv.style.gap = '10px';

            // Player name input
            const nameInput = document.createElement('input');
            nameInput.className = 'editable-input';
            nameInput.value = player.name;
            nameInput.style.width = '200px';
            nameInput.dataset.teamId = team.id;
            nameInput.dataset.division = divisionId;
            nameInput.dataset.playerIndex = playerIndex;
            nameInput.dataset.field = 'name';

            // Position radio buttons container
            const positionContainer = document.createElement('div');
            positionContainer.style.display = 'flex';
            positionContainer.style.gap = '5px';
            positionContainer.style.alignItems = 'center';

            const positions = [
                { value: 'GK', color: '#32CD32', label: 'GK' },
                { value: 'DEF', color: '#FF4500', label: 'DEF' },
                { value: 'MID', color: '#1E90FF', label: 'MID' },
                { value: 'ATK', color: '#FFD700', label: 'ATK' }
            ];

            positions.forEach(pos => {
                const radioLabel = document.createElement('label');
                radioLabel.style.display = 'inline-block';
                radioLabel.style.padding = '4px 8px';
                radioLabel.style.fontSize = '11px';
                radioLabel.style.cursor = 'pointer';
                radioLabel.style.border = '2px outset #c0c0c0';
                radioLabel.style.fontFamily = 'inherit';
                radioLabel.style.textAlign = 'center';
                radioLabel.style.minWidth = '30px';
                radioLabel.style.userSelect = 'none';

                // Set button appearance based on selection
                if (player.position === pos.value) {
                    radioLabel.style.backgroundColor = pos.color;
                    radioLabel.style.color = pos.value === 'ATK' ? '#000' : '#fff';
                    radioLabel.style.fontWeight = 'bold';
                    radioLabel.style.border = '2px inset #c0c0c0';
                } else {
                    radioLabel.style.backgroundColor = '#f0f0f0';
                    radioLabel.style.color = '#666';
                    radioLabel.style.fontWeight = 'normal';
                }

                const radio = document.createElement('input');
                radio.type = 'radio';
                radio.name = `position_${team.id}_${playerIndex}`;
                radio.value = pos.value;
                radio.checked = player.position === pos.value;
                radio.dataset.teamId = team.id;
                radio.dataset.division = divisionId;
                radio.dataset.playerIndex = playerIndex;
                radio.dataset.field = 'position';
                radio.style.display = 'none';

                radioLabel.textContent = pos.label;

                radio.addEventListener('change', function () {
                    if (this.checked) {
                        const allRadios = document.querySelectorAll(`input[name="${this.name}"]`);
                        allRadios.forEach(r => {
                            const label = r.parentElement;
                            label.style.backgroundColor = '#f0f0f0';
                            label.style.color = '#666';
                            label.style.fontWeight = 'normal';
                            label.style.border = '2px outset #c0c0c0';
                        });
                        radioLabel.style.backgroundColor = pos.color;
                        radioLabel.style.color = pos.value === 'ATK' ? '#000' : '#fff';
                        radioLabel.style.fontWeight = 'bold';
                        radioLabel.style.border = '2px inset #c0c0c0';
                    }
                });

                radioLabel.appendChild(radio);
                positionContainer.appendChild(radioLabel);
            });

            // Age input
            const ageInput = document.createElement('input');
            ageInput.className = 'editable-input';
            ageInput.type = 'number';
            ageInput.value = player.age;
            ageInput.style.width = '50px';
            ageInput.dataset.teamId = team.id;
            ageInput.dataset.division = divisionId;
            ageInput.dataset.playerIndex = playerIndex;
            ageInput.dataset.field = 'age';

            // Skill input
            const skillInput = document.createElement('input');
            skillInput.className = 'editable-input';
            skillInput.type = 'number';
            skillInput.value = player.skill;
            skillInput.style.width = '50px';
            skillInput.min = '1';
            skillInput.max = '99';
            skillInput.dataset.teamId = team.id;
            skillInput.dataset.division = divisionId;
            skillInput.dataset.playerIndex = playerIndex;
            skillInput.dataset.field = 'skill';

            // Value input
            const valueInput = document.createElement('input');
            valueInput.className = 'editable-input';
            valueInput.type = 'number';
            valueInput.value = player.value;
            valueInput.style.width = '100px';
            valueInput.dataset.teamId = team.id;
            valueInput.dataset.division = divisionId;
            valueInput.dataset.playerIndex = playerIndex;
            valueInput.dataset.field = 'value';

            // Add labels
            const ageLabel = document.createElement('span');
            ageLabel.textContent = 'Age:';
            ageLabel.style.fontSize = '11px';
            ageLabel.style.color = '#666';

            const skillLabel = document.createElement('span');
            skillLabel.textContent = 'Skill:';
            skillLabel.style.fontSize = '11px';
            skillLabel.style.color = '#666';

            const valueLabel = document.createElement('span');
            valueLabel.textContent = 'Value:';
            valueLabel.style.fontSize = '11px';
            valueLabel.style.color = '#666';

            playerDiv.appendChild(nameInput);
            playerDiv.appendChild(positionContainer);
            playerDiv.appendChild(ageLabel);
            playerDiv.appendChild(ageInput);
            playerDiv.appendChild(skillLabel);
            playerDiv.appendChild(skillInput);
            playerDiv.appendChild(valueLabel);
            playerDiv.appendChild(valueInput);

            const removeButtonStyles = { backgroundColor: '#ffcccc', style: { marginLeft: '10px' } };
            const removeButton = Components.createButton('X', () => this.removePlayer(team.id, divisionId, playerIndex), removeButtonStyles);

            playerDiv.appendChild(removeButton);

            playersSection.appendChild(playerDiv);
        });

        const addPlayerButtonStyles = { backgroundColor: '#90EE90', style: { marginTop: '10px' } };
        const addPlayerButton = Components.createButton('Add New Player', () => this.generateNewPlayer(team.id, divisionId), addPlayerButtonStyles);

        playersSection.appendChild(addPlayerButton);
        editorContent.appendChild(playersSection);
    }


    initializeEventListeners() {
        // EditorController listens for its own success events to update UI
        eventBus.on('editor_saved', () => this.handleEditorSaved());
        eventBus.on('editor_populated', (data) => this.handleEditorPopulated(data));
        eventBus.on('editor_player_generated', (data) => this.handlePlayerGenerated(data));
        eventBus.on('editor_player_removed', (data) => this.handlePlayerRemoved(data));
    }
}

// Create global instance
const editorController = new EditorController();