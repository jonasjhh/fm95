class SquadController {
    constructor() {
        this.isActive = false;
        this.sortColumn = null;
        this.sortDirection = 'asc';
    }

    // Called when tab becomes active
    onTabActivated() {
        this.isActive = true;
        this.updateDisplay();
    }

    // Main display update method
    updateDisplay() {
        this.updateSquadManagementDisplay();
        this.updateSquadStats();
    }

    // Update squad management display (moved from uiController.js)
    updateSquadManagementDisplay() {
        const tbody = document.getElementById('squad-management-list');
        if (!tbody) return; // Squad tab might not be visible

        tbody.innerHTML = '';

        const squad = gameRepository.getSquad();

        // Sort squad by position for better organization
        let sortedSquad;
        if (this.sortColumn && this.sortDirection) {
            sortedSquad = this.sortSquadList(squad, this.sortColumn, this.sortDirection);
        } else {
            // Default sort by position for better organization
            sortedSquad = [...squad].sort((a, b) => {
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
        }

        sortedSquad.forEach((player, index) => {
            const row = tbody.insertRow();
            const originalIndex = squad.indexOf(player);

            // Styling for selected players
            row.className = `squad-row ${player.position}`;
            if (player.selected) {
                row.classList.add('selected');
            }

            const statusInfo = this.getPlayerStatusInfo(player);
            const statusDisplay = statusInfo.length > 0 ? statusInfo.join('<br>') : '-';

            row.innerHTML = `
                <td>${player.name}</td>
                <td>${player.position}</td>
                <td>${player.age}</td>
                <td>${player.skill}</td>
                <td class="currency-cell"><span class="currency-label">NOK</span><span class="currency-value">${player.value.toLocaleString()}</span></td>
                <td>
                    <div style="display: flex; align-items: center; gap: 5px;">
                        <div style="width: 50px; height: 12px; border: 1px solid #666; background: #f0f0f0;">
                            <div style="width: ${player.fitness}%; height: 100%; background: ${player.fitness >= 80 ? '#32CD32' : player.fitness >= 60 ? '#FFD700' : '#FF4500'};"></div>
                        </div>
                        <span style="font-size: 10px;">${player.fitness}%</span>
                    </div>
                </td>
                <td style="font-size: 10px;">${statusDisplay}</td>
            `;

            // Add the sell button to the last cell
            const sellCell = document.createElement('td');
            sellCell.appendChild(Components.createButton('Sell', () => this.sellPlayer(originalIndex), { backgroundColor: '#FFA500' }));
            row.appendChild(sellCell);
        });

        // Update squad statistics
        this.updateSquadStats();
    }

    // Update squad statistics (moved from uiController.js)
    updateSquadStats() {
        const squad = gameRepository.getSquad();

        // Total squad size
        const totalSquadSize = document.getElementById('total-squad-size');
        if (totalSquadSize) {
            totalSquadSize.textContent = squad.length;
        }

        // Total squad value
        const totalValue = squad.reduce((sum, player) => sum + player.value, 0);
        const totalSquadValue = document.getElementById('total-squad-value');
        if (totalSquadValue) {
            totalSquadValue.textContent = totalValue.toLocaleString();
        }

        // Average age
        const averageAge = squad.length > 0 ? Math.round(squad.reduce((sum, player) => sum + player.age, 0) / squad.length) : 0;
        const averageAgeElement = document.getElementById('average-age');
        if (averageAgeElement) {
            averageAgeElement.textContent = averageAge;
        }
    }

    // Sell a player (moved from squadController.js)
    sellPlayer(playerIndex) {
        const squad = gameRepository.getSquad();
        const player = squad[playerIndex];

        if (!player) {
            Utils.showToast('Player not found!', 'error');
            return;
        }

        const sellPrice = player.value;

        // Emit player sell request - let other systems handle the details
        eventBus.emit('player_sell_requested', {
            playerIndex: playerIndex,
            player: player,
            sellPrice: sellPrice
        });
    }

    // Get squad insights (moved from squadController.js)
    getSquadInsights() {
        const squad = gameRepository.getSquad();
        const selectedPlayers = gameRepository.getSelectedPlayers();

        return {
            totalPlayers: squad.length,
            selectedPlayers: selectedPlayers.length,
            availablePlayers: squad.length - selectedPlayers.length,
            positionCounts: {
                GK: squad.filter(p => p.position === 'GK').length,
                DEF: squad.filter(p => p.position === 'DEF').length,
                MID: squad.filter(p => p.position === 'MID').length,
                ATK: squad.filter(p => p.position === 'ATK').length
            },
            averageSkill: Math.round(squad.reduce((sum, p) => sum + p.skill, 0) / squad.length),
            totalValue: squad.reduce((sum, p) => sum + p.value, 0)
        };
    }

    // Get player status information as array (moved from uiController.js)
    getPlayerStatusInfo(player) {
        const statusInfo = [];
        if (player.injury) {
            statusInfo.push(`🏥 ${player.injury.type} (${player.injury.duration} matches)`);
        }
        if (player.suspension) {
            statusInfo.push(`🔴 Suspended (${player.suspension.matches} matches)`);
        }
        if (player.yellowCards && player.yellowCards > 0) {
            statusInfo.push(`🟡 ${player.yellowCards}/5`);
        }
        if (player.retiring) {
            statusInfo.push(`🏁 Retiring`);
        }
        return statusInfo;
    }

    // Format player status as string (moved from uiController.js)
    formatPlayerStatus(player) {
        const statusInfo = this.getPlayerStatusInfo(player);
        return statusInfo.length > 0 ? ` (${statusInfo.join(', ')})` : '';
    }

    // Event Handlers

    // Handle successful player sale (moved from uiController.js)
    handlePlayerSold(sellData) {
        if (!this.isActive) return;

        const { player, sellPrice, newSquadSize } = sellData;

        // Update squad-related displays
        this.updateSquadManagementDisplay();

        // Update finances display (budget will be updated by repository)
        const budgetElements = document.querySelectorAll('#budget');
        budgetElements.forEach(element => {
            element.textContent = gameRepository.getBudget().toLocaleString();
        });

        // Show success message
        Utils.showToast(`${player.name} sold for NOK ${sellPrice.toLocaleString()}!`, "success");
    }

    // Handle squad fitness changes (moved from uiController.js)
    handleSquadFitnessChanged(fitnessData) {
        if (!this.isActive) return;
        this.updateSquadManagementDisplay();
    }

    // Handle budget changes (affects squad value display)
    handleBudgetChanged(budgetData) {
        if (!this.isActive) return;

        // Update budget display in squad tab
        const budgetElements = document.querySelectorAll('#budget');
        budgetElements.forEach(element => {
            element.textContent = gameRepository.getBudget().toLocaleString();
        });
    }

    // Handle player purchase (affects squad size and value)
    handlePlayerPurchased(purchaseData) {
        if (!this.isActive) return;

        const { player, cost } = purchaseData;

        // Update squad display
        this.updateSquadManagementDisplay();

        // Update budget display
        const budgetElements = document.querySelectorAll('#budget');
        budgetElements.forEach(element => {
            element.textContent = gameRepository.getBudget().toLocaleString();
        });

        // Show success message
        Utils.showToast(`${player.name} signed for NOK ${cost.toLocaleString()}!`, "success");
    }

    // Sort squad table by column
    sortSquadTable(column) {
        // Toggle direction if clicking same column, otherwise default to ascending
        if (this.sortColumn === column) {
            this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortColumn = column;
            this.sortDirection = 'asc';
        }

        // Update the display
        this.updateSquadManagementDisplay();
        this.updateSquadTableHeaders();
    }

    // Sort squad list with custom logic per column
    sortSquadList(squad, column, direction) {
        return [...squad].sort((a, b) => {
            let aValue, bValue;

            switch (column) {
                case 'name':
                    aValue = a.name.toLowerCase();
                    bValue = b.name.toLowerCase();
                    break;
                case 'position':
                    // Custom position order: GK, DEF, MID, ATK
                    const posOrder = { 'GK': 0, 'DEF': 1, 'MID': 2, 'ATK': 3 };
                    aValue = posOrder[a.position] ?? 999;
                    bValue = posOrder[b.position] ?? 999;
                    break;
                case 'age':
                    aValue = a.age;
                    bValue = b.age;
                    break;
                case 'skill':
                    aValue = a.skill;
                    bValue = b.skill;
                    break;
                case 'value':
                    aValue = a.value;
                    bValue = b.value;
                    break;
                case 'fitness':
                    aValue = a.fitness;
                    bValue = b.fitness;
                    break;
                default:
                    return 0;
            }

            // Apply direction
            if (direction === 'asc') {
                return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
            } else {
                return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
            }
        });
    }

    // Update squad table headers to show sort direction
    updateSquadTableHeaders() {
        // Reset all sortable headers
        document.querySelectorAll('#squad-tab .sortable-header').forEach(th => {
            th.classList.remove('sorted-asc', 'sorted-desc');
        });

        // Add sort class to current column
        if (this.sortColumn) {
            const headers = document.querySelectorAll('#squad-tab .sortable-header');
            const columnMap = {
                'name': 0,
                'position': 1,
                'age': 2,
                'skill': 3,
                'value': 4,
                'fitness': 5
            };

            const headerIndex = columnMap[this.sortColumn];
            if (headerIndex !== undefined && headers[headerIndex]) {
                const sortClass = this.sortDirection === 'asc' ? 'sorted-asc' : 'sorted-desc';
                headers[headerIndex].classList.add(sortClass);
            }
        }
    }

    // Initialize event listeners
    initializeEventListeners() {
        // Squad-specific events
        eventBus.on('player_sold', (data) => this.handlePlayerSold(data));
        eventBus.on('squad_fitness_changed', (data) => this.handleSquadFitnessChanged(data));
        eventBus.on('budget_changed', (data) => this.handleBudgetChanged(data));
        eventBus.on('player_purchased', (data) => this.handlePlayerPurchased(data));
    }
}

// Create global instance
const squadController = new SquadController();