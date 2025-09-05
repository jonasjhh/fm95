class TacticsController {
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
        this.updateSquadDisplay();
        this.updateSelectedCount();
        this.updateFormationDisplay();
    }

    // Update squad display (moved from uiController.js)
    updateSquadDisplay() {
        const tbody = document.getElementById('squad-list');
        tbody.innerHTML = '';

        const squad = gameRepository.getSquad();
        const sortedSquad = [...squad].sort((a, b) => {
            const posOrder = {
                'GK': 0,
                'DEF': 1,
                'MID': 2,
                'ATK': 3
            };
            if (posOrder[a.position] !== posOrder[b.position]) {
                return posOrder[a.position] - posOrder[b.position];
            }
            return a.name.localeCompare(b.name);
        });

        sortedSquad.forEach((player, index) => {
            const row = tbody.insertRow();
            const isSelected = player.selected;
            const originalIndex = squad.indexOf(player);

            row.className = isSelected ? `player-row selected ${player.position}` : 'player-row bench';
            row.style.cursor = 'pointer';
            row.onclick = () => squadManager.togglePlayer(originalIndex);

            const isAvailable = !player.injury && !player.suspension;

            row.innerHTML = `
                <td>${player.name}</td>
                <td>${player.position}</td>
                <td>${player.age}</td>
                <td>${player.skill}</td>
                <td class="currency-cell"><span class="currency-label">NOK</span><span class="currency-value">${player.value.toLocaleString()}</span></td>
                <td>
                    ${player.injury ?
                    `<div style="display: flex; align-items: center; justify-content: center; color: #FF4500; font-size: 16px;">🏥</div>` :
                    player.suspension ?
                        `<div style="display: flex; align-items: center; justify-content: center; color: #DC143C; font-size: 16px;">🔴</div>` :
                        `<div style="display: flex; align-items: center; gap: 5px;">
                            <div style="width: 50px; height: 12px; border: 1px solid #666; background: #f0f0f0;">
                                <div style="width: ${player.fitness}%; height: 100%; background: ${player.fitness >= 80 ? '#32CD32' : player.fitness >= 60 ? '#FFD700' : '#FF4500'};"></div>
                            </div>
                            <span style="font-size: 10px;">${player.fitness}%</span>
                        </div>`
                }
                </td>
            `;

            // Disable selection for injured/suspended players
            if (!isAvailable) {
                row.style.opacity = '0.6';
                row.onclick = null;
                row.style.cursor = 'not-allowed';
            }
        });

        this.updateSelectedCount();
        this.updateFormationDisplay();
    }

    // Update selected player count (moved from uiController.js)
    updateSelectedCount() {
        const count = gameRepository.getSelectedPlayers().length;
        document.getElementById('selected-count').textContent = count;
    }

    // Update formation display (moved from uiController.js)
    updateFormationDisplay() {
        const selected = gameRepository.getSelectedPlayers();
        const gk = selected.filter(p => p.position === 'GK');
        const def = selected.filter(p => p.position === 'DEF');
        const mid = selected.filter(p => p.position === 'MID');
        const att = selected.filter(p => p.position === 'ATK');

        const selectedCount = selected.length;

        const validationErrors = [];
        if (selectedCount !== 11) {
            if (selectedCount > 11) {
                validationErrors.push(`Too many players selected (${selectedCount}/11)`);
            } else {
                validationErrors.push(`Need ${11 - selectedCount} more players (${selectedCount}/11)`);
            }
        }
        if (gk.length !== 1) {
            if (gk.length === 0) {
                validationErrors.push("Must select 1 goalkeeper");
            } else {
                validationErrors.push(`Too many goalkeepers selected (${gk.length}/1)`);
            }
        }

        // If we have validation errors, show them
        if (validationErrors.length > 0) {
            const errorMessage = validationErrors.join(" • ");
            document.getElementById('formation-name').textContent = `⚠️ ${errorMessage}`;
            document.getElementById('formation-pitch').innerHTML = `<p style="color: red;">${errorMessage}</p>`;
            return;
        }

        // If we have exactly 11 players with 1 GK, check formation validity
        const formationName = `${def.length}-${mid.length}-${att.length}`;
        const isValidFormation = squadManager.checkFormationValidity();

        if (!isValidFormation) {
            const invalidMessage = `${formationName} is not a valid formation`;
            document.getElementById('formation-name').textContent = `⚠️ ${invalidMessage}`;
            document.getElementById('formation-pitch').innerHTML = `<p style="color: red;">${invalidMessage}<br><small>Valid: 3-5-2, 5-3-2, 4-4-2, 4-3-3, 3-4-3, 4-2-4, 4-5-1, 5-4-1</small></p>`;
            return;
        }

        // Valid formation - show it
        const displayName = `${formationName} Formation`;
        document.getElementById('formation-name').textContent = displayName;

        // Create formation display
        const pitchHTML = `
            <div style="margin: 15px 0;">
                ${att.map(p => `<div class="position-player">${Utils.getLastName(p.name)}</div>`).join('')}
            </div>
            <div style="margin: 15px 0;">
                ${mid.map(p => `<div class="position-player">${Utils.getLastName(p.name)}</div>`).join('')}
            </div>
            <div style="margin: 15px 0;">
                ${def.map(p => `<div class="position-player">${Utils.getLastName(p.name)}</div>`).join('')}
            </div>
            <div style="margin: 15px 0;">
                ${gk.map(p => `<div class="position-player">${Utils.getLastName(p.name)}</div>`).join('')}
            </div>
        `;

        document.getElementById('formation-pitch').innerHTML = pitchHTML;
    }

    // Auto-select formation with best players
    autoSelectFormation(def, mid, att) {
        squadManager.autoSelectFormation(def, mid, att);
    }

    // Clear all player selections
    clearSelection() {
        squadManager.clearSelection();
    }

    // Event Handlers

    // Handle player selection changes (moved from uiController.js)
    handlePlayerSelectionChanged(selectionData) {
        if (!this.isActive) return;

        const { playerIndex, player, newSelection } = selectionData;

        // Update all squad-related displays
        this.updateSquadDisplay();
        this.updateSelectedCount();
        this.updateFormationDisplay();
    }

    // Handle squad selection cleared (moved from uiController.js)
    handleSquadSelectionCleared() {
        if (!this.isActive) return;

        this.updateSquadDisplay();
        this.updateSelectedCount();
        this.updateFormationDisplay();
    }

    // Handle auto-formation selection (moved from uiController.js)
    handleFormationAutoSelected(formationData) {
        if (!this.isActive) return;

        const { formation, selectedCount, unavailablePositions, success } = formationData;

        // Update displays
        this.updateSquadDisplay();
        this.updateSelectedCount();
        this.updateFormationDisplay();

        // Show appropriate message
        if (unavailablePositions.length > 0) {
            Utils.showToast('Unable to auto-select formation: Some players may be unavailable due to injury or suspensions.', 'error');
        } else if (success) {
            Utils.showToast(`Formation ${formation} selected successfully!`, 'success');
        }
    }

    // Handle squad fitness changes (affects display)
    handleSquadFitnessChanged(fitnessData) {
        if (!this.isActive) return;
        this.updateSquadDisplay();
    }

    // Handle player purchases (new players added to squad)
    handlePlayerPurchased(purchaseData) {
        if (!this.isActive) return;
        this.updateSquadDisplay();
    }

    // Initialize event listeners
    initializeEventListeners() {
        // Squad selection events
        eventBus.on('player_selection_changed', (data) => this.handlePlayerSelectionChanged(data));
        eventBus.on('squad_selection_cleared', () => this.handleSquadSelectionCleared());
        eventBus.on('formation_auto_selected', (data) => this.handleFormationAutoSelected(data));

        // Squad changes that affect tactics display
        eventBus.on('squad_fitness_changed', (data) => this.handleSquadFitnessChanged(data));
        eventBus.on('player_purchased', (data) => this.handlePlayerPurchased(data));
    }
}

// Create global instance
const tacticsController = new TacticsController();