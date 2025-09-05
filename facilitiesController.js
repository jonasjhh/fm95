class FacilitiesController {
    constructor() {
        this.isActive = false;

        this.facilityLevels = {
            1: { name: 'Amateur', cost: 0 },
            2: { name: 'Professional', cost: { medical: 3_000_000, training: 2_000_000, academy: 2_000_000 } },
            3: { name: 'International', cost: { medical: 7_500_000, training: 6_000_000, academy: 5_000_000 } },
            4: { name: 'World Class', cost: { medical: 20_000_000, training: 15_000_000, academy: 12_000_000 } }
        };

        this.stadiumCapacities = {
            8000: { name: '8,000 Capacity', cost: 2_000_000, incomeMultiplier: 1.1 },
            12000: { name: '12,000 Capacity', cost: 4_000_000, incomeMultiplier: 1.2 },
            18000: { name: '18,000 Capacity', cost: 8_000_000, incomeMultiplier: 1.35 },
            25000: { name: '25,000 Capacity', cost: 15_000_000, incomeMultiplier: 1.5 },
            35000: { name: '35,000 Capacity', cost: 25_000_000, incomeMultiplier: 1.7 },
            50000: { name: '50,000 Capacity', cost: 40_000_000, incomeMultiplier: 1.9 },
            65000: { name: '65,000 Capacity', cost: 60_000_000, incomeMultiplier: 2.2 },
            80000: { name: '80,000 Capacity', cost: 85_000_000, incomeMultiplier: 2.5 },
            100000: { name: '100,000 Capacity', cost: 120_000_000, incomeMultiplier: 2.8 },
            110000: { name: '110,000 Capacity', cost: 150_000_000, incomeMultiplier: 3.0 }
        };

        this.facilityTypes = {
            medical: { name: 'Medical Center', icon: '🏥' },
            training: { name: 'Training Grounds', icon: '⚽' },
            academy: { name: 'Youth Academy', icon: '🎓' },
            stadium: { name: 'Stadium', icon: '🏟️' }
        };
    }

    // Called when tab becomes active
    onTabActivated() {
        this.isActive = true;
        this.updateDisplay();
    }

    // Main display update method
    updateDisplay() {
        this.updateFacilitiesDisplay();
    }

    // Update facilities display (moved from uiController.js)
    updateFacilitiesDisplay() {
        const facilities = gameRepository.getFacilities();
        const budget = gameRepository.getBudget();

        // Update each facility display
        Object.keys(this.facilityTypes).forEach(facilityType => {
            if (facilityType === 'stadium') {
                // Handle stadium separately
                const currentCapacity = gameRepository.getStadiumCapacity();
                const nextCapacity = this.getNextCapacityUpgrade(currentCapacity);
                const incomeMultiplier = this.getIncomeMultiplierForCapacity(currentCapacity);

                // Update capacity display
                const capacityDisplay = document.getElementById('stadium-capacity-display');
                if (capacityDisplay) {
                    capacityDisplay.textContent = `Capacity: ${currentCapacity.toLocaleString()}`;
                }

                // Update income multiplier display
                const incomeDisplay = document.getElementById('stadium-income-display');
                if (incomeDisplay) {
                    incomeDisplay.textContent = `Income Multiplier: ${incomeMultiplier}x`;
                }

                // Update upgrade button
                const upgradeBtn = document.getElementById('stadium-upgrade-btn');
                if (upgradeBtn) {
                    if (!nextCapacity) {
                        upgradeBtn.textContent = 'MAXIMUM CAPACITY';
                        upgradeBtn.disabled = true;
                        upgradeBtn.style.backgroundColor = '#ccc';
                    } else {
                        const upgradeCost = this.getCapacityUpgradeCost(currentCapacity, nextCapacity);
                        const canAfford = budget >= upgradeCost;

                        if (canAfford) {
                            const upgradeButtonStyles = { disabled: false, backgroundColor: '#90EE90', useInnerHTML: true };
                            Components.updateButton(upgradeBtn, `Upgrade to ${nextCapacity.toLocaleString()}<br>Cost: NOK ${upgradeCost.toLocaleString()}`, upgradeButtonStyles);
                        } else {
                            const disabledButtonStyles = { disabled: true, backgroundColor: '#ffcccc', useInnerHTML: true };
                            Components.updateButton(upgradeBtn, `Not enough funds<br>Need: NOK ${upgradeCost.toLocaleString()}`, disabledButtonStyles);
                        }
                    }
                }
            } else {
                // Handle other facilities with existing logic
                const currentLevel = facilities[facilityType] || 1;
                const nextLevel = currentLevel + 1;
                const levelName = this.facilityLevels[currentLevel].name;

                // Update level display
                const levelDisplay = document.getElementById(`${facilityType}-level-display`);
                if (levelDisplay) {
                    levelDisplay.textContent = `Level: ${levelName}`;
                }

                // Update upgrade button
                const upgradeBtn = document.getElementById(`${facilityType}-upgrade-btn`);
                if (upgradeBtn) {
                    if (nextLevel > 4) {
                        upgradeBtn.textContent = 'MAX LEVEL';
                        upgradeBtn.disabled = true;
                        upgradeBtn.style.backgroundColor = '#ccc';
                    } else {
                        const upgradeCost = this.facilityLevels[nextLevel].cost[facilityType];
                        const nextLevelName = this.facilityLevels[nextLevel].name;
                        const canAfford = budget >= upgradeCost;

                        if (canAfford) {
                            const upgradeButtonStyles = { disabled: false, backgroundColor: '#90EE90', useInnerHTML: true };
                            Components.updateButton(upgradeBtn, `Upgrade to ${nextLevelName}<br>Cost: NOK ${upgradeCost.toLocaleString()}`, upgradeButtonStyles);
                        } else {
                            const disabledButtonStyles = { disabled: true, backgroundColor: '#ffcccc', useInnerHTML: true };
                            Components.updateButton(upgradeBtn, `Not enough funds<br>Need: NOK ${upgradeCost.toLocaleString()}`, disabledButtonStyles);
                        }
                    }
                }
            }
        });

        // Update budget display
        const facilitiesBudget = document.getElementById('facilities-budget');
        if (facilitiesBudget) {
            facilitiesBudget.textContent = budget.toLocaleString();
        }

        // Calculate total facility investment
        let totalInvestment = 0;
        Object.keys(this.facilityTypes).forEach(facilityType => {
            if (facilityType !== 'stadium') {
                const currentLevel = facilities[facilityType] || 1;
                for (let level = 2; level <= currentLevel; level++) {
                    totalInvestment += this.facilityLevels[level].cost[facilityType];
                }
            }
        });

        // Add stadium investment
        const currentCapacity = gameRepository.getStadiumCapacity();
        const stadiumCost = this.stadiumCapacities[currentCapacity]?.cost || 0;
        totalInvestment += stadiumCost;

        const totalCostDisplay = document.getElementById('total-facility-cost');
        if (totalCostDisplay) {
            totalCostDisplay.textContent = totalInvestment.toLocaleString();
        }
    }

    // Stadium capacity management methods
    getAvailableCapacities() {
        return Object.keys(this.stadiumCapacities).map(cap => parseInt(cap)).sort((a, b) => a - b);
    }

    getNextCapacityUpgrade(currentCapacity) {
        const capacities = this.getAvailableCapacities();
        const currentIndex = capacities.indexOf(currentCapacity);
        return currentIndex < capacities.length - 1 ? capacities[currentIndex + 1] : null;
    }

    getCapacityUpgradeCost(fromCapacity, toCapacity) {
        const fromCost = this.stadiumCapacities[fromCapacity]?.cost || 0;
        const toCost = this.stadiumCapacities[toCapacity]?.cost || 0;
        return toCost - fromCost;
    }

    getIncomeMultiplierForCapacity(capacity) {
        return this.stadiumCapacities[capacity]?.incomeMultiplier || 1.0;
    }

    // Upgrade facility
    upgradeFacility(facilityType) {
        const currentLevel = gameRepository.getFacilityLevel(facilityType);
        const nextLevel = currentLevel + 1;
        const facilityName = this.facilityTypes[facilityType].name;

        if (nextLevel > 4) {
            Utils.showToast(`${facilityName} is already at maximum level`, 'error');
            return;
        }

        const upgradeCost = this.facilityLevels[nextLevel].cost[facilityType];

        if (!gameRepository.canAfford(upgradeCost)) {
            const shortfall = upgradeCost - gameRepository.getBudget();
            Utils.showToast(`Cannot afford ${facilityName} upgrade. Need NOK ${shortfall.toLocaleString()} more.`, 'error');
            return;
        }

        // Emit upgrade request - let other systems handle the details
        eventBus.emit('facility_upgrade_requested', {
            facilityType: facilityType,
            facilityName: facilityName,
            currentLevel: currentLevel,
            nextLevel: nextLevel,
            cost: upgradeCost
        });
    }

    // Upgrade stadium
    upgradeStadium() {
        const currentCapacity = gameRepository.getStadiumCapacity();
        const nextCapacity = this.getNextCapacityUpgrade(currentCapacity);

        if (!nextCapacity) {
            Utils.showToast('Stadium is already at maximum capacity', 'error');
            return;
        }

        const upgradeCost = this.getCapacityUpgradeCost(currentCapacity, nextCapacity);

        if (!gameRepository.canAfford(upgradeCost)) {
            const shortfall = upgradeCost - gameRepository.getBudget();
            Utils.showToast(`Cannot afford stadium upgrade. Need NOK ${shortfall.toLocaleString()} more.`, 'error');
            return;
        }

        // Emit stadium upgrade request
        eventBus.emit('stadium_upgrade_requested', {
            currentCapacity: currentCapacity,
            nextCapacity: nextCapacity,
            cost: upgradeCost
        });
    }

    generateYouthPlayer() {
        const academyLevel = gameRepository.getFacilityLevel('academy');
        const session = gameRepository.getGameSession();

        // Base youth skill range starts from current division
        let baseMin, baseMax;
        switch (session.currentDivision) {
            case 1: baseMin = 30; baseMax = 60; break;  // Division 1 youth
            case 2: baseMin = 20; baseMax = 50; break;  // Division 2 youth  
            case 3: baseMin = 10; baseMax = 40; break;  // Division 3 youth
            default: baseMin = 10; baseMax = 40; break;
        }

        // Academy facility bonuses
        const academyBonuses = {
            1: { min: 0, max: 0 },    // Amateur: no bonus
            2: { min: 5, max: 8 },    // Professional: +5-8 skill range
            3: { min: 10, max: 15 },  // International: +10-15 skill range
            4: { min: 15, max: 25 }   // World Class: +15-25 skill range
        };

        const bonus = academyBonuses[academyLevel];
        const youthMin = baseMin + bonus.min;
        const youthMax = Math.min(95, baseMax + bonus.max); // Cap at 95

        // Generate youth player
        const names = norwegianNameGenerator.generateUniqueNames(1);
        const positions = ['GK', 'DEF', 'MID', 'ATK'];
        const position = positions[Math.floor(Math.random() * positions.length)];
        const age = 16 + Math.floor(Math.random() * 3); // 16-18 years old

        // Generate skill within youth range
        const skillRange = youthMax - youthMin;
        const skill = youthMin + Math.floor(Math.random() * skillRange);

        const player = squadManager.createPlayer(names[0], position, age, skill);

        return player;
    }

    processYouthDevelopment() {
        // Always promote 2 players, with better academy giving better players
        const playersToPromote = 2;
        const promotedPlayers = [];

        for (let i = 0; i < playersToPromote; i++) {
            const youthPlayer = this.generateYouthPlayer();
            gameRepository.addToSquad(youthPlayer);
            promotedPlayers.push(youthPlayer.name);
        }

        return promotedPlayers;
    }

    // Initialize facilities for division
    initializeFacilitiesForDivision(division) {
        const startingLevel = division === 1 ? 2 : 1;
        let startingCapacity;

        if (division === 1) {
            startingCapacity = 12000; // Division 1 starts at 12k
        } else if (division === 2) {
            startingCapacity = 8000;  // Division 2 starts at 8k
        } else {
            startingCapacity = 5000;  // Division 3 starts at 5k
        }

        gameRepository.updateFacility('medical', startingLevel);
        gameRepository.updateFacility('training', startingLevel);
        gameRepository.updateFacility('academy', startingLevel);
        gameRepository.setStadiumCapacity(startingCapacity);

        console.log(`Initialized facilities at level ${startingLevel} for Division ${division}`);
        console.log(`Initialized stadium capacity at ${startingCapacity} for Division ${division}`);
    }

    // Event Handlers

    // Handle successful facility upgrade (moved from uiController.js)
    handleFacilityUpgraded(upgradeData) {
        if (!this.isActive) return;

        const { facilityName, newLevel, cost } = upgradeData;
        const levelName = this.facilityLevels[newLevel].name;

        // Update facilities display
        this.updateFacilitiesDisplay();

        // Show success message
        Utils.showToast(`${facilityName} upgraded to ${levelName} level!`, "success");
    }

    // Handle successful stadium upgrade (moved from uiController.js)
    handleStadiumUpgraded(upgradeData) {
        if (!this.isActive) return;

        const { newCapacity, cost } = upgradeData;

        // Update facilities display
        this.updateFacilitiesDisplay();

        // Show success message
        Utils.showToast(`Stadium upgraded to ${newCapacity.toLocaleString()} capacity!`, "success");
    }

    // Handle budget changes (affects upgrade button states)
    handleBudgetChanged(budgetData) {
        if (!this.isActive) return;
        this.updateFacilitiesDisplay();
    }

    // Initialize event listeners
    initializeEventListeners() {
        // Facility upgrade events
        eventBus.on('facility_upgraded', (data) => this.handleFacilityUpgraded(data));
        eventBus.on('stadium_upgraded', (data) => this.handleStadiumUpgraded(data));
        eventBus.on('budget_changed', (data) => this.handleBudgetChanged(data));
    }
}

// Create global instance
const facilitiesController = new FacilitiesController();