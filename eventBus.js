class EventBus {
    constructor() {
        this.listeners = {};
    }

    // Register a listener for an event type
    on(eventType, callback) {
        if (Array.isArray(eventType)) {
            eventType.forEach(type => this.on(type, callback));
        } else {
            (this.listeners[eventType] ??= []).push(callback);
        }
    }

    // Remove a listener
    off(eventType, callback) {
        this.listeners[eventType] = this.listeners[eventType]?.filter(cb => cb !== callback);
    }

    // Emit an event with optional data
    emit(eventType, data = null) {
        console.log(`Event emitted: ${eventType}`, data); // Optional, can remove in production
        this.listeners[eventType]?.forEach(callback => {
            try {
                callback(data);
            } catch (error) {
                console.error(`Error in listener for ${eventType}:`, error);
            }
        });
    }
}

// Global event bus instance
const eventBus = new EventBus();
