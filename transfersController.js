class TransfersController {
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
        this.updateTransferDisplay();
        this.updateTransferTableHeaders();
    }

    // Update transfer market display
    updateTransferDisplay() {
        const tbody = document.getElementById('transfer-list');
        if (!tbody) return; // Transfer tab might not be visible

        tbody.innerHTML = '';

        let transferList = gameRepository.getTransferList();
        const budget = gameRepository.getBudget();

        if (transferList.length === 0) {
            const row = tbody.insertRow();
            row.innerHTML = `<td colspan="7" style="text-align: center; font-style: italic;">No players available for transfer</td>`;
            return;
        }

        // Apply current sorting if any
        if (this.sortColumn && this.sortDirection) {
            transferList = this.sortTransferList(transferList, this.sortColumn, this.sortDirection);
        }

        transferList.forEach((player, originalIndex) => {
            const row = tbody.insertRow();
            const canAfford = budget >= player.value;

            // Add position-based coloring (same as squad management)
            row.className = `squad-row ${player.position}`;

            // New player icon
            const newIcon = player.isNew ?
                `<span style="color: #32CD32; font-weight: bold; font-size: 14px;" title="New player on market">★</span>` :
                '';

            let buyButtonElement;
            // Use the player ID for the buy button
            if (canAfford) {
                const buyButtonStyles = { backgroundColor: '#90EE90' };
                buyButtonElement = Components.createButton('Buy', () => transfersController.buyPlayer(player.id), buyButtonStyles);
            } else {
                buyButtonElement = document.createElement('span');
                buyButtonElement.textContent = 'Too expensive';
                buyButtonElement.style.color = '#999';
                buyButtonElement.style.fontStyle = 'italic';
            }

            // Color row based on affordability
            if (!canAfford) {
                row.style.backgroundColor = '#ffeeee';
                row.style.color = '#666';
            }

            row.innerHTML = `
                <td style="text-align: center;">${newIcon}</td>    
                <td>${player.name}</td>
                <td>${player.position}</td>
                <td>${player.age}</td>
                <td>${player.skill}</td>
                <td class="currency-cell"><span class="currency-label">NOK</span><span class="currency-value">${player.value.toLocaleString()}</span></td>
            `;

            // Add the buy button to its own cell in the row
            const buyCell = document.createElement('td');
            buyCell.appendChild(buyButtonElement);
            row.appendChild(buyCell);
        });
    }

    // Buy player from transfer market (moved from appController.js)
    buyPlayer(playerId) {
        const transferList = gameRepository.getTransferList();
        const playerIndex = transferList.findIndex(player => player.id === playerId);

        if (playerIndex === -1) {
            Utils.showToast('Player no longer available!', 'error');
            return;
        }

        const player = transferList[playerIndex];

        if (!gameRepository.canAfford(player.value)) {
            const shortfall = player.value - gameRepository.getBudget();
            Utils.showToast(`Cannot afford ${player.name}. Need NOK ${shortfall.toLocaleString()} more.`, 'error');
            return;
        }

        // Emit single event - let other systems handle the details
        eventBus.emit('player_purchase_requested', {
            player: player,
            playerIndex: playerIndex,
            cost: player.value
        });
    }

    // Refresh transfer market (moved from appController.js)
    refreshTransferMarket() {
        const transferList = [];

        // Generate 15-25 random players for transfer (more variety)
        const playerCount = 15 + Math.floor(Math.random() * 11);

        for (let i = 0; i < playerCount; i++) {
            const player = squadManager.generateRandomPlayer();
            player.isNew = true;
            transferList.push(player);
        }

        gameRepository.setTransferList(transferList);
        console.log(`Generated ${transferList.length} players for transfer market`);

        Utils.showToast(`Transfer market refreshed - ${transferList.length} new players available!`, 'info');

        // Update display if active
        if (this.isActive) {
            this.updateTransferDisplay();
        }
    }

    // Sort transfer list (moved from uiController.js)
    sortTransferList(transferList, column, direction) {
        return [...transferList].sort((a, b) => {
            let aValue, bValue;

            switch (column) {
                case 'new':
                    aValue = a.isNew ? 1 : 0;
                    bValue = b.isNew ? 1 : 0;
                    break;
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
                case 'price':
                    aValue = a.transferPrice || a.value;
                    bValue = b.transferPrice || b.value;
                    break;
                default:
                    return 0;
            }

            // Apply direction consistently for all cases
            if (direction === 'asc') {
                return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
            } else {
                return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
            }
        });
    }

    // Sort transfer table by column (moved from uiController.js)
    sortTransferTable(column) {
        // Toggle direction if clicking same column, otherwise default to ascending
        if (this.sortColumn === column) {
            this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortColumn = column;
            this.sortDirection = 'asc';
        }

        // Update the display
        this.updateTransferDisplay();
        this.updateTransferTableHeaders();
    }

    // Update transfer table headers to show sort direction (moved from uiController.js)
    updateTransferTableHeaders() {
        // Reset all sortable headers
        document.querySelectorAll('#transfers-tab .sortable-header').forEach(th => {
            th.classList.remove('sorted-asc', 'sorted-desc');
        });

        // Add sort class to current column
        if (this.sortColumn) {
            const headers = document.querySelectorAll('#transfers-tab .sortable-header');
            const columnMap = {
                'new': 0,
                'name': 1,
                'position': 2,
                'age': 3,
                'skill': 4,
                'price': 5
            };

            const headerIndex = columnMap[this.sortColumn];
            if (headerIndex !== undefined && headers[headerIndex]) {
                const sortClass = this.sortDirection === 'asc' ? 'sorted-asc' : 'sorted-desc';
                headers[headerIndex].classList.add(sortClass);
            }
        }
    }

    // Get transfer market statistics
    getTransferMarketStats() {
        const transferList = gameRepository.getTransferList();
        const budget = gameRepository.getBudget();

        const affordable = transferList.filter(p => p.value <= budget);
        const byPosition = {
            GK: transferList.filter(p => p.position === 'GK').length,
            DEF: transferList.filter(p => p.position === 'DEF').length,
            MID: transferList.filter(p => p.position === 'MID').length,
            ATK: transferList.filter(p => p.position === 'ATK').length
        };

        const averagePrice = transferList.length > 0
            ? Math.round(transferList.reduce((sum, p) => sum + p.value, 0) / transferList.length)
            : 0;

        const cheapest = transferList.length > 0
            ? Math.min(...transferList.map(p => p.value))
            : 0;

        const mostExpensive = transferList.length > 0
            ? Math.max(...transferList.map(p => p.value))
            : 0;

        return {
            totalPlayers: transferList.length,
            affordablePlayers: affordable.length,
            positionBreakdown: byPosition,
            averagePrice: averagePrice,
            cheapestPlayer: cheapest,
            mostExpensivePlayer: mostExpensive,
            budgetCoverage: budget > 0 ? Math.round((affordable.length / transferList.length) * 100) : 0
        };
    }

    // Event Handlers

    // Handle successful player purchase (moved from uiController.js)
    handlePlayerPurchased(purchaseData) {
        if (!this.isActive) return;

        const { player, cost } = purchaseData;

        // Update transfer display and budget
        this.updateTransferDisplay();

        // Show success message
        Utils.showToast(`${player.name} signed for NOK ${cost.toLocaleString()}!`, "success");
    }

    // Handle budget changes (affects affordability display)
    handleBudgetChanged(budgetData) {
        if (!this.isActive) return;
        this.updateTransferDisplay();
    }

    handleTransferMarketUpdated(updateData) {
        if (!this.isActive) return;
        this.updateTransferDisplay();
    }

    // Initialize event listeners
    initializeEventListeners() {
        // Transfer-specific events
        eventBus.on('player_purchased', (data) => this.handlePlayerPurchased(data));
        eventBus.on('budget_changed', (data) => this.handleBudgetChanged(data));
        eventBus.on('transfer_market_updated', (data) => this.handleTransferMarketUpdated(data));
    }
}

// Create global instance
const transfersController = new TransfersController();