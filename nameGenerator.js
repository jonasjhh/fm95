// nameGenerator.js - Norwegian name generation logic

class NorwegianNameGenerator {
    constructor(nameData = null) {
        // Use provided data or fall back to global NORWEGIAN_NAMES
        this.nameData = nameData || (typeof NORWEGIAN_NAMES !== 'undefined' ? NORWEGIAN_NAMES : null);
        
        if (!this.nameData) {
            throw new Error('No name data provided. Please ensure nameData.js is loaded first.');
        }

        // Reference the arrays from the data
        this.firstNames = this.nameData.firstNames;
        this.lastNames = this.nameData.lastNames;
    }

    // Generate a single random Norwegian name
    generateName() {
        const firstName = this.getRandomElement(this.firstNames);
        const lastName = this.getRandomElement(this.lastNames);
        
        return `${firstName} ${lastName}`;
    }

    // Generate multiple unique names
    generateUniqueNames(count) {
        const names = new Set();
        let attempts = 0;
        const maxAttempts = count * 10; // Prevent infinite loops
        
        while (names.size < count && attempts < maxAttempts) {
            names.add(this.generateName());
            attempts++;
        }
        
        return Array.from(names);
    }

    // Utility method to get random element from array
    getRandomElement(array) {
        return array[Math.floor(Math.random() * array.length)];
    }
}

// Create global instance
const norwegianNameGenerator = new NorwegianNameGenerator();