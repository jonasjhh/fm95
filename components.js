class Components {
    static createButton(text, onClick, options = {}) {
        const button = document.createElement('button');
        button.className = `btn${options.className ? ` ${options.className}` : ''}`;
        this.updateButton(button, text, { onClick, ...options });
        return button;
    }

    static updateButton(buttonElement, text, options = {}) {
        if (!buttonElement) return;

        // Set text
        buttonElement[options.useInnerHTML ? 'innerHTML' : 'textContent'] = text;

        // Optional states
        if (options.disabled !== undefined) buttonElement.disabled = options.disabled;
        if (options.backgroundColor) buttonElement.style.backgroundColor = options.backgroundColor;
        if (options.style) Object.assign(buttonElement.style, options.style);
        if (options.onClick) buttonElement.onclick = options.onClick;
    }

    static renderTable(containerId, { headers = [], rows = [], className = '' }) {
        const container = document.getElementById(containerId);
        if (!container) return;

        container.innerHTML = ''; // Clear old table

        const table = document.createElement('table');
        if (className) table.className = className;

        // Build header
        if (headers.length) {
            const thead = document.createElement('thead');
            const tr = document.createElement('tr');
            headers.forEach(h => {
                const th = document.createElement('th');
                th.textContent = h;
                tr.appendChild(th);
            });
            thead.appendChild(tr);
            table.appendChild(thead);
        }

        // Build rows
        const tbody = document.createElement('tbody');
        rows.forEach(row => {
            const tr = document.createElement('tr');
            row.forEach(cell => {
                const td = document.createElement('td');
                td.textContent = cell;
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        });
        table.appendChild(tbody);

        container.appendChild(table);
    }
}
