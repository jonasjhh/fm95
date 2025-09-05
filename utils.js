const Utils = {
    // Toggle a single element's visibility
    toggleVisibility(elementId, show) {
        const element = document.getElementById(elementId);
        if (!element) return;
        element.classList.toggle('hidden', !show);
    },

    // Toggle multiple screens: show specified, hide the rest
    toggleScreens(showIds = [], hideIds = []) {
        showIds.forEach(id => this.toggleVisibility(id, true));
        hideIds.forEach(id => this.toggleVisibility(id, false));
    },

    // Extract last name from full name
    getLastName(fullName) {
        return fullName?.split(' ').pop() ?? '';
    },

    // Show toast notification with queue management
    showToast(message, type = 'info', duration = 4000) {
        Utils.toastQueue ??= [];
        Utils.isShowingToast ??= false;

        Utils.toastQueue.push({ message, type, duration });
        if (!Utils.isShowingToast) Utils.processToastQueue();
    },

    // Process toast queue
    processToastQueue() {
        if (!Utils.toastQueue?.length) {
            Utils.isShowingToast = false;
            return;
        }

        Utils.isShowingToast = true;
        const { message, type, duration } = Utils.toastQueue.shift();

        const existingToast = document.querySelector('.toast');
        if (existingToast) existingToast.remove();

        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        document.body.appendChild(toast);

        // Show animation
        requestAnimationFrame(() => toast.classList.add('show'));

        // Hide and remove after duration
        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => {
                toast.remove();
                Utils.processToastQueue();
            }, 300);
        }, duration);
    }
};
