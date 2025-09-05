// financesController.js - Club Finances Display Controller

class FinancesController {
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
        this.updateFinancials();
        this.updateGameStats();
    }

    // Update financial display (moved from uiController.js)
    updateFinancials() {
        const budget = gameRepository.getBudget();
        const squad = gameRepository.getSquad();
        const session = gameRepository.getGameSession();

        // Update all budget displays (they all use the same ID now)
        const budgetElements = document.querySelectorAll('#budget');
        budgetElements.forEach(element => {
            element.textContent = budget.toLocaleString();
        });

        // Update squad size if element exists
        const squadSize = document.getElementById('squad-size');
        if (squadSize) {
            squadSize.textContent = squad.length;
        }

        // Update finances tab with actual game mechanics
        // Calculate actual squad value
        const totalSquadValue = squad.reduce((total, player) => total + player.value, 0);

        // Get facilities investment
        const facilities = gameRepository.getFacilities();
        let totalFacilityInvestment = 0;
        Object.keys(facilitiesController.facilityTypes).forEach(facilityType => {
            if (facilityType !== 'stadium') { // Stadium handled separately
                const currentLevel = facilities[facilityType] || 1;
                for (let level = 2; level <= currentLevel; level++) {
                    totalFacilityInvestment += facilitiesController.facilityLevels[level].cost[facilityType];
                }
            }
        });

        // Add stadium investment
        const currentCapacity = gameRepository.getStadiumCapacity();
        const stadiumCost = facilitiesController.stadiumCapacities[currentCapacity]?.cost || 0;
        totalFacilityInvestment += stadiumCost;

        // Calculate budget changes
        const startingBudget = gameRepository.getStartingBudgetForDivision(session.currentDivision);
        const moneySpent = startingBudget - budget;

        // Calculate expected income from remaining home games
        const playerDivisionFixtures = gameRepository.getDivisionFixtures(session.currentDivision);
        const remainingHomeGames = playerDivisionFixtures.filter(f =>
            !f.played && f.home === session.selectedTeamId
        ).length;

        let expectedIncome = 0;
        if (remainingHomeGames > 0) {
            const baseIncome = gameRepository.getBaseHomeGameIncome(session.currentDivision);
            const stadiumCapacity = gameRepository.getStadiumCapacity();
            const stadiumMultiplier = facilitiesController.getIncomeMultiplierForCapacity(stadiumCapacity);

            // Get remaining home fixtures to analyze opponents
            const remainingHomeFixtures = playerDivisionFixtures.filter(f =>
                !f.played && f.home === session.selectedTeamId
            );

            // Calculate expected income for each remaining home fixture
            remainingHomeFixtures.forEach(fixture => {
                // Apply opponent multiplier (use average of range)
                const opponentMultiplier = gameRepository.getExpectedOpponentMultiplier(fixture.away, session.currentDivision);

                // Apply stadium multiplier
                let fixtureIncome = baseIncome * opponentMultiplier * stadiumMultiplier;

                // Account for randomness by using the middle of the range (1.0x instead of 0.85-1.15x)
                // This gives a reasonable estimate

                expectedIncome += fixtureIncome;
            });

            expectedIncome = Math.round(expectedIncome);
        }

        // Calculate net worth
        const netWorth = budget + totalSquadValue + totalFacilityInvestment;

        // Update finance displays if they exist
        const currentBudgetElement = document.getElementById('current-budget');
        if (currentBudgetElement) currentBudgetElement.textContent = budget.toLocaleString();

        const squadValueElement = document.getElementById('squad-value');
        if (squadValueElement) squadValueElement.textContent = totalSquadValue.toLocaleString();

        const facilityInvestmentElement = document.getElementById('facility-investment');
        if (facilityInvestmentElement) facilityInvestmentElement.textContent = totalFacilityInvestment.toLocaleString();

        const moneySpentElement = document.getElementById('money-spent');
        if (moneySpentElement) {
            moneySpentElement.textContent = moneySpent.toLocaleString();
            moneySpentElement.style.color = moneySpent >= 0 ? '#dc3545' : '#28a745';
        }

        const expectedIncomeElement = document.getElementById('expected-income');
        if (expectedIncomeElement) expectedIncomeElement.textContent = expectedIncome.toLocaleString();

        const netWorthElement = document.getElementById('net-worth');
        if (netWorthElement) {
            netWorthElement.textContent = `NOK ${netWorth.toLocaleString()}`;
            netWorthElement.style.color = '#000';
        }
    }

    // Update game stats panel (finances-related parts moved from uiController.js)
    updateGameStats() {
        const session = gameRepository.getGameSession();
        const teamsData = gameRepository.getTeamsData();

        // Update financial elements in stats panel
        const budgetElement = document.getElementById('budget');
        if (budgetElement) {
            budgetElement.textContent = gameRepository.getBudget().toLocaleString();
        }

        // Update league position for financial context
        this.updateLeaguePosition();
    }

    // Update league position (moved from uiController.js)
    updateLeaguePosition() {
        const session = gameRepository.getGameSession();
        const leagueTable = gameRepository.getDivisionLeagueTable(session.currentDivision);

        if (Array.isArray(leagueTable) && leagueTable.length > 0) {
            const playerTeam = leagueTable.find(team => team.teamId === session.selectedTeamId);
            const positionElement = document.getElementById('league-position');

            if (positionElement && playerTeam) {
                positionElement.textContent = `${playerTeam.position}/${leagueTable.length}`;
            }
        }
    }

    // Calculate financial summary for analysis
    calculateFinancialSummary() {
        const budget = gameRepository.getBudget();
        const squad = gameRepository.getSquad();
        const session = gameRepository.getGameSession();
        const facilities = gameRepository.getFacilities();

        // Squad value
        const totalSquadValue = squad.reduce((total, player) => total + player.value, 0);
        const averagePlayerValue = squad.length > 0 ? Math.round(totalSquadValue / squad.length) : 0;

        // Facilities investment
        let totalFacilityInvestment = 0;
        Object.keys(facilitiesController.facilityTypes).forEach(facilityType => {
            if (facilityType !== 'stadium') {
                const currentLevel = facilities[facilityType] || 1;
                for (let level = 2; level <= currentLevel; level++) {
                    totalFacilityInvestment += facilitiesController.facilityLevels[level].cost[facilityType];
                }
            }
        });

        // Stadium investment
        const currentCapacity = gameRepository.getStadiumCapacity();
        const stadiumCost = facilitiesController.stadiumCapacities[currentCapacity]?.cost || 0;
        totalFacilityInvestment += stadiumCost;

        // Budget analysis
        const startingBudget = gameRepository.getStartingBudgetForDivision(session.currentDivision);
        const budgetChange = budget - startingBudget;
        const budgetChangePercent = startingBudget > 0 ? Math.round((budgetChange / startingBudget) * 100) : 0;

        // Financial health assessment
        let financialHealth = 'Good';
        if (budget < 100000) {
            financialHealth = 'Poor';
        } else if (budget < 500000) {
            financialHealth = 'Fair';
        } else if (budget > 2000000) {
            financialHealth = 'Excellent';
        }

        return {
            currentBudget: budget,
            startingBudget: startingBudget,
            budgetChange: budgetChange,
            budgetChangePercent: budgetChangePercent,
            squadValue: totalSquadValue,
            averagePlayerValue: averagePlayerValue,
            facilityInvestment: totalFacilityInvestment,
            netWorth: budget + totalSquadValue + totalFacilityInvestment,
            financialHealth: financialHealth,
            squadSize: squad.length
        };
    }

    // Get financial advice based on current situation
    getFinancialAdvice() {
        const summary = this.calculateFinancialSummary();
        const session = gameRepository.getGameSession();
        const advice = [];

        // Budget advice
        if (summary.currentBudget < 200000) {
            advice.push("💰 Budget is low - consider selling some players to raise funds");
        } else if (summary.currentBudget > 3000000) {
            advice.push("💎 Strong budget - good time to invest in facilities or star players");
        }

        // Squad value advice
        if (summary.averagePlayerValue < 100000) {
            advice.push("📈 Squad value is low - focus on developing young talent");
        } else if (summary.averagePlayerValue > 500000) {
            advice.push("⭐ High-value squad - protect your investments");
        }

        // Division-specific advice
        if (session.currentDivision === 3 && summary.facilityInvestment < 500000) {
            advice.push("🏗️ Consider upgrading facilities to support promotion push");
        } else if (session.currentDivision === 1 && summary.facilityInvestment < 2000000) {
            advice.push("🏟️ Top division requires world-class facilities");
        }

        return advice.length > 0 ? advice : ["✅ Your finances look stable"];
    }

    // Event Handlers

    // Handle budget changes (moved from uiController.js)
    handleBudgetChanged(budgetData) {
        if (!this.isActive) return;
        this.updateFinancials();
    }

    // Handle player purchase (affects finances)
    handlePlayerPurchased(purchaseData) {
        if (!this.isActive) return;
        this.updateFinancials();
    }

    // Handle player sale (affects finances)
    handlePlayerSold(sellData) {
        if (!this.isActive) return;
        this.updateFinancials();
    }

    // Handle facility upgrade (affects finances)
    handleFacilityUpgraded(upgradeData) {
        if (!this.isActive) return;
        this.updateFinancials();
    }

    // Handle stadium upgrade (affects finances)
    handleStadiumUpgraded(upgradeData) {
        if (!this.isActive) return;
        this.updateFinancials();
    }

    // Handle league table changes (affects position display)
    handleLeagueTableChanged(tableData) {
        if (!this.isActive) return;
        this.updateLeaguePosition();
    }

    // Initialize event listeners
    initializeEventListeners() {
        // Financial events
        eventBus.on('budget_changed', (data) => this.handleBudgetChanged(data));
        eventBus.on('player_purchased', (data) => this.handlePlayerPurchased(data));
        eventBus.on('player_sold', (data) => this.handlePlayerSold(data));
        eventBus.on('facility_upgraded', (data) => this.handleFacilityUpgraded(data));
        eventBus.on('stadium_upgraded', (data) => this.handleStadiumUpgraded(data));
        eventBus.on('league_table_changed', (data) => this.handleLeagueTableChanged(data));
    }
}

// Create global instance
const financesController = new FinancesController();