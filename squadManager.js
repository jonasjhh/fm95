// squadManager.js - Squad Management and Player Operations

class SquadManager {
    constructor() {
        // Initialize squad manager
        this.nextPlayerId = 10000;
    }

    // Toggle player selection
    togglePlayer(playerIndex) {
        const player = gameRepository.getSquad()[playerIndex];

        // Check if player is available to play
        if (!player.selected) {
            if (player.injury) {
                Utils.showToast(`${player.name} is injured and cannot play (${player.injury.duration} matches remaining)`, 'error');
                return;
            }
            if (player.suspension) {
                Utils.showToast(`${player.name} is suspended and cannot play (${player.suspension.matches} remaining)`, 'error');
                return;
            }
        }

        // Calculate new selection state
        const newSelection = !player.selected;

        // Update selection
        gameRepository.updatePlayerSelection(playerIndex, newSelection);

        // Emit event - let UI handle the updates
        eventBus.emit('player_selection_changed', {
            playerIndex: playerIndex,
            player: player,
            newSelection: newSelection
        });
    }

    // Check if current formation is valid
    checkFormationValidity() {
        const selected = gameRepository.getSelectedPlayers();
        const gk = selected.filter(p => p.position === 'GK').length;
        const def = selected.filter(p => p.position === 'DEF').length;
        const mid = selected.filter(p => p.position === 'MID').length;
        const att = selected.filter(p => p.position === 'ATK').length;

        if (selected.length !== 11) return false;

        const validFormations = [
            [1, 3, 5, 2], // 3-5-2
            [1, 5, 3, 2], // 5-3-2  
            [1, 4, 4, 2], // 4-4-2
            [1, 4, 3, 3], // 4-3-3
            [1, 3, 4, 3], // 3-4-3
            [1, 4, 2, 4], // 4-2-4
            [1, 4, 5, 1], // 4-5-1
            [1, 5, 4, 1]  // 5-4-1
        ];

        const currentFormation = [gk, def, mid, att];
        const isValid = validFormations.some(formation =>
            formation[0] === currentFormation[0] &&
            formation[1] === currentFormation[1] &&
            formation[2] === currentFormation[2] &&
            formation[3] === currentFormation[3]
        );

        return isValid;
    }

    // Clear all player selections
    clearSelection() {
        gameRepository.clearPlayerSelections();

        // Emit event - let UI handle the updates
        eventBus.emit('squad_selection_cleared');
    }

    // Auto-select formation with best players
    autoSelectFormation(def, mid, att) {
        gameRepository.clearPlayerSelections();

        const squad = gameRepository.getSquad();

        // Helper: filter available players for a position and sort by skill + fitness preference
        const getPlayers = (position) => {
            return squad
                .filter(p => p.position === position && this.isPlayerAvailable(p))
                .sort((a, b) => (b.fitness >= 80) - (a.fitness >= 80) || b.skill - a.skill);
        };

        const positions = {
            GK: getPlayers('GK'),
            DEF: getPlayers('DEF'),
            MID: getPlayers('MID'),
            ATK: getPlayers('ATK')
        };

        const formation = [
            { pos: 'GK', count: 1 },
            { pos: 'DEF', count: def },
            { pos: 'MID', count: mid },
            { pos: 'ATK', count: att }
        ];

        let selectedCount = 0;
        const unavailablePositions = [];

        formation.forEach(requirement => {
            const availablePlayers = positions[requirement.pos];
            const actualCount = Math.min(requirement.count, availablePlayers.length);

            if (actualCount < requirement.count) {
                unavailablePositions.push(`${requirement.pos}: need ${requirement.count}, only ${actualCount} available`);
            }

            for (let i = 0; i < actualCount; i++) {
                const playerIndex = squad.indexOf(availablePlayers[i]);
                gameRepository.updatePlayerSelection(playerIndex, true);
                selectedCount++;
            }
        });

        // Emit event with formation details
        eventBus.emit('formation_auto_selected', {
            formation: `${def}-${mid}-${att}`,
            selectedCount: selectedCount,
            unavailablePositions: unavailablePositions,
            success: unavailablePositions.length === 0 && selectedCount === 11
        });
    }

    isPlayerAvailable(player) {
        return !(player.injury?.duration > 0 || player.suspension?.matches > 0);
    }

    // Generate a complete squad of 20 players
    generateSquad(division = 3) {
        // Check if name generator is available
        if (typeof norwegianNameGenerator === 'undefined') {
            console.error('Name generator not available');
            return [];
        }

        const names = norwegianNameGenerator.generateUniqueNames(20); // Generate 20 unique names
        const players = [];
        let nameIndex = 0;

        // 2 Goalkeepers
        for (let i = 0; i < 2; i++) {
            players.push(this.createPlayer(names[nameIndex++], 'GK', null, null, division));
        }

        // 6 Defenders  
        for (let i = 0; i < 6; i++) {
            players.push(this.createPlayer(names[nameIndex++], 'DEF', null, null, division));
        }

        // 7 Midfielders
        for (let i = 0; i < 7; i++) {
            players.push(this.createPlayer(names[nameIndex++], 'MID', null, null, division));
        }

        // 5 Attackers
        for (let i = 0; i < 5; i++) {
            players.push(this.createPlayer(names[nameIndex++], 'ATK', null, null, division));
        }

        return players;
    }

    // Create a player object with realistic stats
    createPlayer(name, position, age = null, skill = null, division = null) {
        // Generate realistic ages if not provided
        if (age === null) {
            const ageRoll = Math.random();
            if (ageRoll < 0.1) {
                age = 16 + Math.floor(Math.random() * 3); // 16-18 (youth prospects)
            } else if (ageRoll < 0.7) {
                age = 19 + Math.floor(Math.random() * 10); // 19-28 (prime years)
            } else {
                age = 29 + Math.floor(Math.random() * 7); // 29-35 (veterans)
            }
        }

        // Generate skill if not provided
        if (skill === null) {
            skill = this.generateSkillForDivision(division);
        }

        // Calculate value using the provided age and skill
        const value = this.calculatePlayerValue(age, skill, position);

        return {
            id: this.nextPlayerId++,
            name: name,
            position: position,
            age: age,
            skill: skill,
            value: value,
            fitness: 90 + Math.floor(Math.random() * 11),
            selected: false
        };
    }

    // Enhance existing player data with generated stats
    enhancePlayer(playerData, division = null) {
        // If player already has all fields including ID, return as-is
        if (playerData.id && playerData.age && playerData.skill && playerData.value && playerData.fitness !== undefined) {
            return playerData;
        }

        // Generate missing fields
        const enhancedPlayer = {
            id: playerData.id || this.nextPlayerId++,  // Generate ID if missing
            name: playerData.name,
            position: playerData.position,
            selected: playerData.selected || false
        };

        // Generate age if missing
        if (!playerData.age) {
            const ageRoll = Math.random();
            if (ageRoll < 0.1) {
                enhancedPlayer.age = 16 + Math.floor(Math.random() * 3); // 16-18 (youth prospects)
            } else if (ageRoll < 0.7) {
                enhancedPlayer.age = 19 + Math.floor(Math.random() * 10); // 19-28 (prime years)
            } else {
                enhancedPlayer.age = 29 + Math.floor(Math.random() * 7); // 29-35 (veterans)
            }
        } else {
            enhancedPlayer.age = playerData.age;
        }

        // Generate skill if missing
        if (!playerData.skill) {
            enhancedPlayer.skill = this.generateSkillForDivision(division);
        } else {
            enhancedPlayer.skill = playerData.skill;
        }

        // Calculate value if missing (using the new value calculation)
        if (!playerData.value) {
            enhancedPlayer.value = this.calculatePlayerValue(enhancedPlayer.age, enhancedPlayer.skill, enhancedPlayer.position);
        } else {
            enhancedPlayer.value = playerData.value;
        }

        // Generate fitness if missing
        if (playerData.fitness === undefined) {
            enhancedPlayer.fitness = 90 + Math.floor(Math.random() * 11); // 90-100% fitness
        } else {
            enhancedPlayer.fitness = playerData.fitness;
        }

        return enhancedPlayer;
    }

    generateSkillForDivision(division = null) {
        // Get division-based skill ranges
        let targetDivision = division;
        if (!targetDivision) {
            const session = gameRepository.getGameSession();
            targetDivision = session?.currentDivision || null; // Default to default
        }

        let skillMin = 10;
        let skillMax = 40;

        switch (targetDivision) {
            case 1:
                skillMin = 30;
                skillMax = 60;
                break;  // Division 1: 30-60
            case 2:
                skillMin = 20;
                skillMax = 50;
                break;   // Division 2: 20-50  
            case 3:
                skillMin = 10;
                skillMax = 40;
                break;   // Division 3: 10-40
            default:
                skillMin = 1;
                skillMax = 100;
                break;
        }

        const skillRange = skillMax - skillMin;
        let baseSkill = skillMin + Math.floor(Math.random() * skillRange);
        return Math.max(skillMin, Math.min(skillMax, baseSkill));
    }

    // Generate a single random player
    generateRandomPlayer() {
        const names = norwegianNameGenerator.generateUniqueNames(1);
        const positions = ['GK', 'DEF', 'MID', 'ATK'];
        const position = positions[Math.floor(Math.random() * positions.length)];

        return this.createPlayer(names[0], position);
    }

    calculatePlayerValue(age, skill, position) {
        // Clamp skill
        skill = Math.max(0, Math.min(100, skill));

        // Constants
        const A = 0.201;          // Pre-scaled for old90/old100
        const k = 0.0848810995;

        // Base skill value
        let value = 1_000_000 * A * (Math.exp(k * skill) - 1);

        // Age factor
        let ageFactor;
        if (age < 20) {
            // Young players: base factor + high potential bonus
            const baseFactor = age / 20; // Scale to 20 instead of 21
            const potentialBonus = (20 - age) * 0.15; // High potential bonus (0.2-0.8 range)
            ageFactor = baseFactor + potentialBonus;
        } else if (age < 24) {
            // Rising players: base factor + medium potential bonus  
            const baseFactor = 1.0; // Full value at this age
            const potentialBonus = (23 - age) * 0.05; // Medium potential bonus (0.1-0.4 range)
            ageFactor = baseFactor + potentialBonus;
        } else if (age < 29) {
            // Prime players: peak value
            ageFactor = 1.0;
        } else if (age <= 32) {
            // Early decline: slight decline
            ageFactor = Math.exp(-0.05 * (age - 28)); // Gentler decline than older players
        } else {
            // Older players: steeper decline
            ageFactor = Math.exp(-0.08 * (age - 28));
        }
        value *= ageFactor;

        // Position bonus
        if (position === 'GK' && skill >= 70) value *= 1.05;
        else if (position === 'ATK' && skill >= 75) value *= 1.1;

        // Random ±10%
        value *= 0.9 + Math.random() * 0.2;

        // Round to nearest 10k, min 25k
        return Math.max(25_000, Math.round(value / 10_000) * 10_000);
    }


    // Mark players for retirement at start of season
    markPlayersForRetirement() {
        const squad = gameRepository.getSquad();

        squad.forEach(player => {
            if (!player.retiring && player.age >= 35) {
                // Retirement probability increases with age
                const retirementChance = (player.age - 34) * 0.15; // 15% at 35, 30% at 36, etc.
                if (Math.random() < retirementChance) {
                    player.retiring = true;
                    player.value = 0; // Retiring players have no transfer value
                }
            }
        });
    }

    processSeasonEndRetirements() {
        const squad = gameRepository.getSquad();
        const retiredPlayers = [];

        // Remove players marked for retirement (in reverse to avoid index issues)
        for (let i = squad.length - 1; i >= 0; i--) {
            const player = squad[i];
            if (player.retiring) {
                retiredPlayers.push(player.name);
                squad.splice(i, 1);
            }
        }

        return retiredPlayers;
    }

    healInjuries() {
        const squad = gameRepository.getSquad();
        const healedPlayers = [];

        squad.forEach((player, index) => {
            if (player.injury && player.injury.duration > 0) {
                player.injury.duration--;

                if (player.injury.duration <= 0) {
                    delete player.injury;
                    healedPlayers.push(player.name);
                }
            }
        });

        return healedPlayers;
    }

    processSuspensions() {
        const squad = gameRepository.getSquad();
        const returnedPlayers = [];

        squad.forEach((player, index) => {
            if (player.suspension && player.suspension.matches > 0) {
                player.suspension.matches--;

                if (player.suspension.matches <= 0) {
                    if (player.suspension.type === 'yellow') {
                        player.yellowCards = 0; // Reset yellow cards after serving ban
                    }
                    delete player.suspension;
                    returnedPlayers.push(player.name);
                }
            }
        });

        return returnedPlayers;
    }

    // Get formation info for display
    getFormationInfo() {
        const selected = gameRepository.getSelectedPlayers();
        const gk = selected.filter(p => p.position === 'GK').length;
        const def = selected.filter(p => p.position === 'DEF').length;
        const mid = selected.filter(p => p.position === 'MID').length;
        const att = selected.filter(p => p.position === 'ATK').length;

        return {
            gk,
            def,
            mid,
            att,
            total: selected.length,
            isValid: this.checkFormationValidity(),
            formationName: `${def}-${mid}-${att}`
        };
    }

    // Validate if team can play (11 players, 1 GK, valid formation)
    canPlay() {
        const selected = gameRepository.getSelectedPlayers();
        return selected.length === 11 &&
            selected.filter(p => p.position === 'GK').length === 1 &&
            this.checkFormationValidity();
    }

    // Get squad statistics
    getSquadStats() {
        const squad = gameRepository.getSquad();
        const selected = gameRepository.getSelectedPlayers();

        return {
            totalPlayers: squad.length,
            selectedPlayers: selected.length,
            averageAge: Math.round(squad.reduce((sum, p) => sum + p.age, 0) / squad.length),
            averageSkill: Math.round(squad.reduce((sum, p) => sum + p.skill, 0) / squad.length),
            totalValue: squad.reduce((sum, p) => sum + p.value, 0),
            averageFitness: Math.round(squad.reduce((sum, p) => sum + p.fitness, 0) / squad.length),
            positionCounts: {
                GK: squad.filter(p => p.position === 'GK').length,
                DEF: squad.filter(p => p.position === 'DEF').length,
                MID: squad.filter(p => p.position === 'MID').length,
                ATK: squad.filter(p => p.position === 'ATK').length
            }
        };
    }

    // Rest players (increase fitness for unselected players)
    restUnselectedPlayers() {
        const squad = gameRepository.getSquad();
        const medicalLevel = gameRepository.getFacilityLevel('medical');
        let playersRested = 0;

        // Medical facility recovery bonuses
        const medicalBonuses = {
            1: 0,   // Amateur: no bonus
            2: 2,   // Professional: +3 recovery
            3: 5,   // International: +6 recovery  
            4: 8   // World Class: +10 recovery
        };

        const medicalBonus = medicalBonuses[medicalLevel];

        squad.forEach((player, index) => {
            if (!player.selected) {
                const baseRecovery = 10;
                const randomBonus = Math.floor(Math.random() * 3); // 0-2 random

                // Age-based recovery bonus
                let ageRecoveryBonus = 0;
                if (player.age < 20) {
                    // Young players: +3 fitness recovery bonus
                    ageRecoveryBonus = 2;
                } else if (player.age < 24) {
                    // Rising players: +2 fitness recovery bonus
                    ageRecoveryBonus = 1;
                } else if (player.age > 32) {
                    // Older players: -2 fitness recovery penalty
                    ageRecoveryBonus = -1;
                }

                const fitnessGain = baseRecovery + medicalBonus + randomBonus;
                const newFitness = Math.min(100, player.fitness + fitnessGain);
                gameRepository.updatePlayerFitness(index, newFitness);
                playersRested++;
            }
        });

        return playersRested;
    }

    // Age all players by one year at season end
    processSeasonEndAging() {
        const squad = gameRepository.getSquad();

        squad.forEach((player, index) => {
            const newAge = player.age + 1;

            // Update age and recalculate value based on new age
            const newValue = this.calculatePlayerValue(newAge, player.skill, player.position);

            gameRepository.updateSquadPlayer(index, {
                age: newAge,
                value: newValue
            });
        });

        console.log(`Aged all players by 1 year`);
    }

    // Process skill development at season end
    processSeasonEndSkillDevelopment(overrideTrainingLevel = null, overrideAcademyLevel = null) {
        const squad = gameRepository.getSquad();
        const trainingLevel = overrideTrainingLevel || gameRepository.getFacilityLevel('training');
        const academyLevel = overrideAcademyLevel || gameRepository.getFacilityLevel('academy');
        const developedPlayers = [];

        // Training facility modifiers
        const trainingModifiers = {
            1: { bonus: 0 },
            2: { bonus: 1 },
            3: { bonus: 1 },
            4: { bonus: 2 }
        };

        // Academy facility bonuses for young and rising players (16-23)
        const academyModifiers = {
            1: { youthBonus: 1, risingBonus: 1 },
            2: { youthBonus: 2, risingBonus: 1 },
            3: { youthBonus: 3, risingBonus: 2 },
            4: { youthBonus: 4, risingBonus: 2 }
        };

        const modifier = trainingModifiers[trainingLevel];
        const academyModifier = academyModifiers[academyLevel];

        squad.forEach((player, index) => {
            let skillChange = 0;
            let developmentType = '';

            if (player.age < 20) {
                // Youth: random skill gain 0–(training + youth academy bonus)
                const maxYouth = modifier.bonus + academyModifier.youthBonus;
                skillChange = Math.floor(Math.random() * (maxYouth + 1)); // 0…maxYouth
                developmentType = skillChange > 0 ? 'improved' : 'unchanged';
            } else if (player.age < 24) {
                // Rising: random skill gain 0–(training + rising academy bonus)
                const maxRising = modifier.bonus + academyModifier.risingBonus;
                skillChange = Math.floor(Math.random() * (maxRising + 1)); // 0…maxRising
                developmentType = skillChange > 0 ? 'improved' : 'unchanged';
            } else if (player.age < 29) {
                // Prime players: skill gain by training, 50% chance of extra +1 at levels 1 & 3
                const base = [0, 1, 1, 2][trainingLevel - 1];
                const extra = (trainingLevel === 1 || trainingLevel === 3) && Math.random() < 0.5 ? 1 : 0;
                skillChange = base + extra;
                developmentType = skillChange > 0 ? 'improved' : 'unchanged';
            } else if (player.age <= 32) {
                // Early decline: base 30% decline, 10% improve at training 1, shift 5% per level of training facilities
                const improveChance = 0.10 + 0.05 * (trainingLevel - 1);
                const declineChance = 0.30 - 0.05 * (trainingLevel - 1);
                const roll = Math.random();

                if (roll < improveChance) {
                    [skillChange, developmentType] = [1, 'improved'];
                } else if (roll < improveChance + declineChance) {
                    [skillChange, developmentType] = [-1, 'declined'];
                } else {
                    [skillChange, developmentType] = [0, 'unchanged'];
                }
            } else {
                // Older players: Shift between 0 -> -2, adjusted per level of by training facilities
                const smallChangeChance = 0.30 + 0.05 * (trainingLevel - 1);
                const largeChangeChance = 0.50 - 0.10 * (trainingLevel - 1);
                const roll = Math.random();

                if (roll < smallChangeChance) {
                    [skillChange, developmentType] = [0, 'unchanged'];
                } else if (roll < smallChangeChance + largeChangeChance) {
                    [skillChange, developmentType] = [-2, 'declined'];
                } else {
                    [skillChange, developmentType] = [-1, 'declined'];
                }
            }

            // Apply skill change and recalculate value
            if (skillChange !== 0) {
                const oldSkill = player.skill;
                const newSkill = Math.max(5, Math.min(99, player.skill + skillChange));
                const newValue = this.calculatePlayerValue(player.age, newSkill, player.position);

                gameRepository.updateSquadPlayer(index, {
                    skill: newSkill,
                    value: newValue
                });

                developedPlayers.push({
                    name: player.name,
                    oldSkill: oldSkill,
                    newSkill: newSkill,
                    change: skillChange,
                    type: developmentType
                });
            }
        });

        return developedPlayers;
    }

    // Process AI team squad changes at season end
    processAITeamSquadChanges() {
        const teamsData = gameRepository.getTeamsData();
        const session = gameRepository.getGameSession();

        Object.keys(teamsData).forEach(divisionId => {
            teamsData[divisionId].teams.forEach(team => {
                // Skip player's team (handled separately)
                if (parseInt(divisionId) === session.currentDivision && team.id === session.selectedTeamId) {
                    return;
                }

                this.processAITeamSeasonEnd(team, parseInt(divisionId));
            });
        });
    }

    // Process single AI team at season end
    processAITeamSeasonEnd(team, divisionId) {
        // Temporarily set this team as "squad" to reuse existing methods
        const originalSquad = gameRepository.getSquad();
        const originalFacilities = gameRepository.getFacilities();
        gameRepository.setSquad(team.players);

        // 1. Age players and apply skill development (reuse existing logic)
        this.processSeasonEndAging();
        this.processSeasonEndSkillDevelopment(1, 1);

        // 2. Get updated squad after aging/development
        const updatedPlayers = gameRepository.getSquad();

        // 3. Identify players to replace
        const playersToReplace = this.identifyPlayersToReplace(updatedPlayers);

        // 4. Replace identified players with youth recruits
        this.replacePlayersWithYouth(updatedPlayers, playersToReplace, divisionId);

        // 5. Update team with new squad
        team.players = updatedPlayers;

        // Restore original player squad
        gameRepository.setSquad(originalSquad);
    }

    // Identify players to replace: all 35+ year olds + 2 worst players under 35
    identifyPlayersToReplace(players) {
        const playersToReplace = [];

        // 1. Find all players who are 35+
        const retiringPlayers = players.filter(p => p.age >= 35);
        playersToReplace.push(...retiringPlayers);

        // 2. Find 2 worst players (lowest skill) that are not 35+
        const under35Players = players.filter(p => p.age < 35);
        const sortedBySkill = [...under35Players].sort((a, b) => a.skill - b.skill);
        const worstTwoPlayers = sortedBySkill.slice(0, 2);
        playersToReplace.push(...worstTwoPlayers);

        return playersToReplace;
    }

    // Replace identified players with youth recruits in same positions
    replacePlayersWithYouth(players, playersToReplace, divisionId) {
        playersToReplace.forEach(playerToReplace => {
            // Remove the old player
            const index = players.findIndex(p => p.id === playerToReplace.id);
            if (index !== -1) {
                players.splice(index, 1);

                // Add new youth recruit in same position
                const newRecruit = this.generateAIYouthRecruit(playerToReplace.position, divisionId);
                players.push(newRecruit);
            }
        });
    }

    // Generate youth recruit for AI team (reuses existing generation logic)
    generateAIYouthRecruit(position, divisionId) {
        // Use existing generateRandomPlayer but customize for youth and division
        const basePlayer = this.generateRandomPlayer();

        // Override with youth characteristics
        basePlayer.position = position; // Keep same position as replaced player
        basePlayer.age = 16 + Math.floor(Math.random() * 3); // 16-18 years old

        // Adjust skill for division and youth
        const divisionModifier = { 1: 0, 2: -3, 3: -6 };
        const youthSkill = 25 + Math.floor(Math.random() * 25); // 25-50 base
        basePlayer.skill = Math.max(15, youthSkill + (divisionModifier[divisionId] || 0));

        // Recalculate value with new age and skill
        basePlayer.value = this.calculatePlayerValue(basePlayer.age, basePlayer.skill, basePlayer.position);
        basePlayer.fitness = 95 + Math.floor(Math.random() * 6);

        return basePlayer;
    }

    initializeEventListeners() {
    }
}

// Create global instance
const squadManager = new SquadManager();