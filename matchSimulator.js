// matchSimulator.js - UI integration for match simulation
class MatchSimulator {
    constructor() {
        this.currentEvents = [];
        this.currentEventIndex = 0;
        this.homeScore = 0;
        this.awayScore = 0;
        this.isSimulating = false;
        this.simulationInterval = null;
        this.homeTeamName = '';
        this.awayTeamName = '';
    }

    // Convert player squad to match engine format
    convertSquadToMatchFormat(players) {
        const team = {
            GK: [],
            DEF: [],
            MID: [],
            ATK: []
        };

        const teamData = {
            goalkeeper: [],
            defence: [],
            midfield: [],
            attack: []
        };

        // For AI teams, we need to auto-select a starting XI if no players are selected
        const selectedPlayers = players.filter(p => p.selected);
        let playersToUse;

        if (selectedPlayers.length === 0) {
            // Auto-select best XI for AI teams
            playersToUse = this.autoSelectStartingXI(players);
        } else {
            playersToUse = selectedPlayers;
        }

        playersToUse.forEach(player => {
            // Fitness affects performance: above 80 = no penalty, below 50 = significant penalty
            let fitnessMultiplier;
            if (player.fitness >= 80) {
                fitnessMultiplier = 1.0; // No penalty for fit players
            } else if (player.fitness >= 50) {
                // Linear decline from 100% at 80 fitness to 80% at 50 fitness
                fitnessMultiplier = 0.8 + (player.fitness - 50) * 0.2 / 30;
            } else {
                // Considerable penalty below 50 fitness: 40% to 80% performance
                fitnessMultiplier = 0.4 + (player.fitness * 0.4 / 50);
            }

            // Age-based performance variance
            let agePerformanceMultiplier = 1.0;
            if (player.age < 20) {
                // Young players: 90-110% skill contribution (unpredictable)
                agePerformanceMultiplier = 0.9 + (Math.random() * 0.2); // 0.9 to 1.1
            } else if (player.age < 24) {
                // Rising players: 95-105% skill contribution (slight variance)
                agePerformanceMultiplier = 0.95 + (Math.random() * 0.1); // 0.95 to 1.05
            }
            // Prime and older players (24+): no variance, always 100%

            const adjustedSkill = player.skill * fitnessMultiplier;
            team[player.position].push(adjustedSkill);

            // Store player data with names for events
            const playerData = {
                id: player.id,
                name: player.name,
                skill: adjustedSkill,
                position: player.position
            };

            switch (player.position) {
                case 'GK':
                    teamData.goalkeeper.push(playerData);
                    break;
                case 'DEF':
                    teamData.defence.push(playerData);
                    break;
                case 'MID':
                    teamData.midfield.push(playerData);
                    break;
                case 'ATK':
                    teamData.attack.push(playerData);
                    break;
            }
        });

        return { stats: team, players: teamData };
    }

    // Auto-select starting XI for AI teams
    autoSelectStartingXI(players) {
        const positions = {
            'GK': players.filter(p => p.position === 'GK').sort((a, b) => b.skill - a.skill),
            'DEF': players.filter(p => p.position === 'DEF').sort((a, b) => b.skill - a.skill),
            'MID': players.filter(p => p.position === 'MID').sort((a, b) => b.skill - a.skill),
            'ATK': players.filter(p => p.position === 'ATK').sort((a, b) => b.skill - a.skill)
        };

        const startingXI = [];

        // Select best players by position (4-4-2 formation as default)
        if (positions.GK.length > 0) startingXI.push(positions.GK[0]); // 1 GK

        for (let i = 0; i < 4 && i < positions.DEF.length; i++) { // 4 DEF
            startingXI.push(positions.DEF[i]);
        }

        for (let i = 0; i < 4 && i < positions.MID.length; i++) { // 4 MID
            startingXI.push(positions.MID[i]);
        }

        for (let i = 0; i < 2 && i < positions.ATK.length; i++) { // 2 ATK
            startingXI.push(positions.ATK[i]);
        }

        return startingXI;
    }

    // Start match simulation
    startSimulation(homeTeamName, awayTeamName, playerTeam, opponentTeam, isPlayerHome, preCalculatedResult = null) {
        this.homeTeamName = homeTeamName;
        this.awayTeamName = awayTeamName;
        this.homeScore = 0;
        this.awayScore = 0;
        this.currentEventIndex = 0;
        this.isSimulating = true;

        // Always use pre-calculated result
        this.currentEvents = preCalculatedResult.events || [];

        // Show match simulation interface
        this.showMatchInterface();

        // Start event playback
        this.playNextEvent();
    }

    showMatchInterface() {
        Utils.toggleScreens(['match-simulation'], ['game-interface']);

        // Initialize display
        document.getElementById('match-home-team').textContent = this.homeTeamName;
        document.getElementById('match-away-team').textContent = this.awayTeamName;
        document.getElementById('match-home-score').textContent = '0';
        document.getElementById('match-away-score').textContent = '0';
        document.getElementById('match-minute').textContent = "1'";
        document.getElementById('match-events').innerHTML = '<p>Match starting...</p>';

        // Reset buttons for new match
        const skipButton = document.querySelector('#match-simulation button[onclick="matchSimulator.skipToEnd()"]');
        const resetSkipButtonStyles = { disabled: false, backgroundColor: '', style: { display: 'inline-block' } };
        Components.updateButton(skipButton, 'Skip to End', resetSkipButtonStyles);

        const continueButton = document.getElementById('continue-after-match');
        if (continueButton) {
            continueButton.style.display = 'none';
        }
    }

    playNextEvent() {
        if (!this.isSimulating) return;

        if (this.currentEventIndex < this.currentEvents.length) {
            const event = this.currentEvents[this.currentEventIndex];
            this.processEvent(event);
            this.currentEventIndex++;

            const delay = this.calculateEventDelay(event);
            this.simulationInterval = setTimeout(() => {
                this.playNextEvent();
            }, delay);
        } else {
            // Simulation complete
            this.completeSimulation();
        }

        // Update minute display with context
        const currentMinute = this.currentEventIndex < this.currentEvents.length
            ? this.currentEvents[this.currentEventIndex]?.minute || 90
            : 90;

        const matchSituation = this.getMatchSituation();
        let minuteDisplay = `${currentMinute}'`;

        // Add context indicators for dramatic moments
        if (matchSituation.isVeryLateInMatch && matchSituation.isCloseGame) {
            minuteDisplay += ' ⚡'; // Lightning bolt for tense final moments
        } else if (matchSituation.isLateInMatch) {
            minuteDisplay += ' 🔥'; // Fire for late game intensity
        }

        document.getElementById('match-minute').textContent = minuteDisplay;
    }

    processEvent(event) {
        if (event.type === 'goal') {
            if (event.possession === 'home') {
                this.homeScore++;
            } else {
                this.awayScore++;
            }

            // Update score display
            document.getElementById('match-home-score').textContent = this.homeScore;
            document.getElementById('match-away-score').textContent = this.awayScore;
        }

        // Add event to display
        this.addEventToDisplay(event);
    }

    // Calculate delay based on event type, match situation, and timing
    calculateEventDelay(event) {
        let baseDelay = 400; // Base delay reduced from 500ms

        // 1. Event importance modifiers
        const eventDelays = {
            'goal': 1500,         // Major highlight
            'penalty': 1000,      // High drama
            'penalty_save': 1000, // Huge moment
            'penalty_miss': 1000, // Big miss
            'card': 1000,         // Important
            'injury': 750,        // Needs pause
            'save': 1250,         // Notable stop
            'shot': 750,          // Exciting
            'corner': 400,        // Set piece
            'free_kick': 400,     // Set piece
            'header': 400,        // Action play
            'cross': 200,         // Medium
            'tackle': 200,        // Defensive
            'interception': 200,  // Defensive
            'dribble': 300,       // Skill play
            'through_ball': 300,  // Key pass
            'clearance': 200,     // Routine
            'pass': 200,          // Routine
            'throw_in': 200,      // Routine
            'goal_kick': 200,     // Routine
            'offside': 300,       // Pause in play
            'foul': 600           // Pause for decision
        };

        baseDelay = eventDelays[event.type] || baseDelay;

        // 2. Match situation modifiers
        const matchSituation = this.getMatchSituation();

        if (matchSituation.isLateInMatch) {
            baseDelay *= 1.3; // Late events get 30% more time (tension builds)
        }

        if (matchSituation.isCloseGame) {
            baseDelay *= 1.2; // Close games get 20% more time (every moment matters)
        }

        if (matchSituation.isEarlyInMatch) {
            baseDelay *= 0.8; // Early events move 20% faster (building momentum)
        }

        // 3. Event success/failure modifiers
        if (event.success === false) {
            baseDelay *= 0.8; // Failed actions move quicker (less dramatic)
        } else if (event.success === true && ['dribble', 'cross', 'through_ball'].includes(event.type)) {
            baseDelay *= 1.4; // Successful skill plays get more time
        }

        // 4. Add slight randomization to feel more natural
        const randomFactor = 0.85 + (Math.random() * 0.3); // ±15% variation

        return Math.round(baseDelay * randomFactor);
    }

    // Analyze current match situation for pacing decisions
    getMatchSituation() {
        const currentMinute = this.currentEventIndex < this.currentEvents.length
            ? this.currentEvents[this.currentEventIndex]?.minute || 0
            : 90;

        const scoreDifference = Math.abs(this.homeScore - this.awayScore);

        return {
            isEarlyInMatch: currentMinute <= 15,
            isLateInMatch: currentMinute >= 75,
            isVeryLateInMatch: currentMinute >= 85,
            isCloseGame: scoreDifference <= 1,
            isBlowout: scoreDifference >= 3,
            currentMinute: currentMinute,
            scoreDifference: scoreDifference
        };
    }

    addEventToDisplay(event) {
        const eventsContainer = document.getElementById('match-events');
        const eventElement = document.createElement('div');
        eventElement.className = 'match-event';

        const teamName = event.possession === 'home' ? this.homeTeamName :
            event.possession === 'away' ? this.awayTeamName : 'Unknown';

        let eventText = '';
        let backgroundColor = '#f9f9f9';
        let iconEmoji = '';
        let textColor = '#000';

        // Helper function to get player name
        const getPlayerName = (playerObj) => {
            return playerObj?.name || 'Player';
        };

        switch (event.type) {
            case 'goal':
                iconEmoji = '⚽';
                if (event.subType === 'penalty') {
                    eventText = `PENALTY GOAL! ${getPlayerName(event.player)} converts from the spot!`;
                } else {
                    eventText = `GOAL! ${getPlayerName(event.player)} finds the back of the net!`;
                }
                backgroundColor = '#90EE90';
                textColor = '#006400';
                eventElement.style.fontWeight = 'bold';
                eventElement.style.fontSize = '15px';
                break;
            case 'save':
                iconEmoji = '🧤';
                eventText = `Brilliant save by ${getPlayerName(event.player)}!`;
                backgroundColor = '#87CEEB';
                textColor = '#4682B4';
                break;
            case 'shot':
                if (event.subType === 'miss') {
                    iconEmoji = '📤';
                    eventText = `${getPlayerName(event.player)} sends the ball wide of the target`;
                    backgroundColor = '#FFE4B5';
                    textColor = '#8B4513';
                } else if (event.subType === 'blocked') {
                    iconEmoji = '🛡️';
                    eventText = `${getPlayerName(event.player)}'s shot is bravely blocked`;
                    backgroundColor = '#DDA0DD';
                    textColor = '#8B008B';
                } else {
                    iconEmoji = '🎯';
                    eventText = `${getPlayerName(event.player)} takes aim at goal`;
                    backgroundColor = '#FFE4B5';
                    textColor = '#8B4513';
                }
                break;
            case 'card':
                iconEmoji = event.cardType === 'red' ? '🔴' : '🟡';
                eventText = `${getPlayerName(event.player)} sees ${event.cardType === 'red' ? 'RED' : 'YELLOW'}!`;
                backgroundColor = event.cardType === 'red' ? '#FFB6C1' : '#FFFF99';
                textColor = event.cardType === 'red' ? '#8B0000' : '#B8860B';
                eventElement.style.fontWeight = 'bold';
                break;
            case 'injury':
                iconEmoji = '🏥';
                eventText = `${getPlayerName(event.player)} is down with ${event.injuryType ? 'a ' + event.injuryType.toLowerCase() : 'an injury'}`;
                backgroundColor = '#FFB6C1';
                textColor = '#8B0000';
                break;
            case 'corner':
                iconEmoji = '🚩';
                eventText = `${getPlayerName(event.player)} takes the corner kick`;
                backgroundColor = '#F0E68C';
                textColor = '#8B8B00';
                break;
            case 'free_kick':
                iconEmoji = '⚡';
                eventText = `${getPlayerName(event.player)} steps up for the free kick`;
                backgroundColor = '#DDA0DD';
                textColor = '#8B008B';
                break;
            case 'throw_in':
                iconEmoji = '👐';
                eventText = `${getPlayerName(event.player)} takes the throw-in`;
                backgroundColor = '#F5F5DC';
                textColor = '#696969';
                break;
            case 'goal_kick':
                iconEmoji = '🥅';
                eventText = `${getPlayerName(event.player)} takes the goal kick`;
                backgroundColor = '#F0F8FF';
                textColor = '#4682B4';
                break;
            case 'penalty':
                iconEmoji = '🎯';
                eventText = `${getPlayerName(event.player)} steps up to take the penalty`;
                backgroundColor = '#FFE4B5';
                textColor = '#8B4513';
                eventElement.style.fontWeight = 'bold';
                break;
            case 'penalty_save':
                iconEmoji = '🧤';
                eventText = `PENALTY SAVE! ${getPlayerName(event.player)} denies the spot kick!`;
                backgroundColor = '#87CEEB';
                textColor = '#4682B4';
                eventElement.style.fontWeight = 'bold';
                break;
            case 'penalty_miss':
                iconEmoji = '📤';
                eventText = `PENALTY MISS! ${getPlayerName(event.player)} sends it wide!`;
                backgroundColor = '#FFB6C1';
                textColor = '#8B0000';
                eventElement.style.fontWeight = 'bold';
                break;
            case 'header':
                iconEmoji = '🗣️';
                eventText = `${getPlayerName(event.player)} rises for the header`;
                backgroundColor = '#FFE4B5';
                textColor = '#8B4513';
                break;
            case 'cross':
                iconEmoji = '⏩';
                if (event.success) {
                    eventText = `${getPlayerName(event.player)} delivers a dangerous cross`;
                    backgroundColor = '#F0FFF0';
                    textColor = '#228B22';
                } else {
                    eventText = `${getPlayerName(event.player)}'s cross is cleared`;
                    backgroundColor = '#FFE4E1';
                    textColor = '#8B4513';
                }
                break;
            case 'clearance':
                iconEmoji = '🛡️';
                eventText = `${getPlayerName(event.player)} clears the danger`;
                backgroundColor = '#E6E6FA';
                textColor = '#483D8B';
                break;
            case 'interception':
                iconEmoji = '⚡';
                eventText = `${getPlayerName(event.player)} intercepts the ball`;
                backgroundColor = '#DDA0DD';
                textColor = '#8B008B';
                break;
            case 'tackle':
                iconEmoji = '🦵';
                eventText = `${getPlayerName(event.player)} makes a crucial tackle`;
                backgroundColor = '#DDA0DD';
                textColor = '#8B008B';
                break;
            case 'dribble':
                iconEmoji = '⚡';
                if (event.success) {
                    eventText = `${getPlayerName(event.player)} beats the defender`;
                    backgroundColor = '#F0FFF0';
                    textColor = '#228B22';
                } else {
                    eventText = `${getPlayerName(event.player)} is dispossessed`;
                    backgroundColor = '#FFE4E1';
                    textColor = '#8B4513';
                }
                break;
            case 'pass':
                iconEmoji = event.success ? '✅' : '❌';
                if (event.success) {
                    eventText = `Nice play by ${getPlayerName(event.player)}`;
                    backgroundColor = '#F0FFF0';
                    textColor = '#228B22';
                } else {
                    eventText = `${getPlayerName(event.player)} loses possession`;
                    backgroundColor = '#FFE4E1';
                    textColor = '#8B4513';
                }
                break;
            case 'through_ball':
                iconEmoji = '⚡';
                if (event.success) {
                    eventText = `${getPlayerName(event.player)} threads the needle`;
                    backgroundColor = '#F0FFF0';
                    textColor = '#228B22';
                } else {
                    eventText = `${getPlayerName(event.player)}'s through ball is cut out`;
                    backgroundColor = '#FFE4E1';
                    textColor = '#8B4513';
                }
                break;
            case 'offside':
                iconEmoji = '🚫';
                eventText = `Offside! ${getPlayerName(event.player)} caught in an offside position`;
                backgroundColor = '#FFA07A';
                textColor = '#8B4513';
                break;
            case 'foul':
                if (event.subType === 'penalty_area') {
                    iconEmoji = '⛔';
                    eventText = `PENALTY! ${getPlayerName(event.player)} fouls in the box!`;
                    backgroundColor = '#FFB6C1';
                    textColor = '#8B0000';
                    eventElement.style.fontWeight = 'bold';
                } else {
                    iconEmoji = '⚠️';
                    eventText = `${getPlayerName(event.player)} commits a foul`;
                    backgroundColor = '#FFF8DC';
                    textColor = '#B8860B';
                }
                break;
            default:
                iconEmoji = '⚽';
                eventText = `${event.type} - ${teamName}`;
                backgroundColor = '#f9f9f9';
                textColor = '#000';
                console.warn(`Unhandled event type: ${event.type}`, event);
                break;
        }

        // Rest of the styling code stays the same...
        eventElement.style.backgroundColor = backgroundColor;
        eventElement.style.color = textColor;
        eventElement.style.border = '1px solid #ccc';
        eventElement.style.borderRadius = '6px';
        eventElement.style.margin = '3px 0';
        eventElement.style.padding = '10px';
        eventElement.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';

        eventElement.innerHTML = `
            <div style="display: flex; align-items: center; gap: 10px;">
                <span class="event-minute" style="font-weight: bold; color: #666; min-width: 40px; font-size: 11px;">${event.minute}'</span>
                <span class="event-icon" style="font-size: 18px; min-width: 25px; text-align: center;">${iconEmoji}</span>
                <span class="event-description" style="flex: 1; line-height: 1.3;">${eventText}</span>
            </div>
        `;

        eventsContainer.appendChild(eventElement);
        eventsContainer.scrollTop = eventsContainer.scrollHeight;
    }

    completeSimulation() {
        this.isSimulating = false;

        // Hide skip button since simulation is complete
        const skipButton = document.querySelector('#match-simulation button[onclick="matchSimulator.skipToEnd()"]');
        if (skipButton) {
            skipButton.style.display = 'none';
        }

        // Add final result
        const eventsContainer = document.getElementById('match-events');
        const finalResult = document.createElement('div');
        finalResult.className = 'match-event final-result';
        finalResult.innerHTML = `
        <span class="event-minute">FT</span>
        <span class="event-description">Final Result: ${this.homeTeamName} ${this.homeScore} - ${this.awayScore} ${this.awayTeamName}</span>
    `;
        finalResult.style.backgroundColor = '#FFD700';
        finalResult.style.fontWeight = 'bold';
        finalResult.style.textAlign = 'center';
        eventsContainer.appendChild(finalResult);

        // Show continue button
        document.getElementById('continue-after-match').style.display = 'block';
    }

    // Return to game with results
    returnToGame() {
        // Hide match interface
        document.getElementById('match-simulation').style.display = 'none';
        document.getElementById('game-interface').style.display = 'block';

        // Return the complete match result
        return {
            homeScore: this.homeScore,
            awayScore: this.awayScore,
            events: this.currentEvents || []
        };
    }

    getMatchResult() {
        return {
            homeScore: this.homeScore,
            awayScore: this.awayScore,
            events: this.currentEvents || []
        };
    }

    // Skip to end of match
    skipToEnd() {
        // Prevent multiple clicks
        const skipButton = document.querySelector('#match-simulation button[onclick="matchSimulator.skipToEnd()"]');
        const skipButtonStyles = { disabled: true, backgroundColor: '#ccc' };
        Components.updateButton(skipButton, 'Skipping...', skipButtonStyles);

        if (this.simulationInterval) {
            clearTimeout(this.simulationInterval);
        }

        // Process and display all remaining events instantly
        while (this.currentEventIndex < this.currentEvents.length) {
            const event = this.currentEvents[this.currentEventIndex];

            // Update scores for goals
            if (event.type === 'goal') {
                if (event.possession === 'home') {
                    this.homeScore++;
                } else {
                    this.awayScore++;
                }
            }

            // Display ALL events (goals, cards, injuries, chances)
            this.addEventToDisplay(event);

            this.currentEventIndex++;
        }

        // Update final score
        document.getElementById('match-home-score').textContent = this.homeScore;
        document.getElementById('match-away-score').textContent = this.awayScore;
        document.getElementById('match-minute').textContent = "90'";

        // Hide the skip button and complete simulation
        if (skipButton) {
            skipButton.style.display = 'none';
        }

        this.completeSimulation();
    }
}

// Global instance
const matchSimulator = new MatchSimulator();