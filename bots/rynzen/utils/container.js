class ContainerBuilder {
    constructor() {
        this.type = 17;
        this.components = [];
    }

    addTextDisplayComponents(text) {
        this.components.push({
            type: 10,
            content: String(text)
        });
        return this;
    }

    addSeparatorComponents() {
        this.components.push({
            type: 14
        });
        return this;
    }

    addActionRowComponents(components) {
        this.components.push({
            type: 1,
            components: (Array.isArray(components) ? components : [components]).map(c => 
                typeof c.toJSON === 'function' ? c.toJSON() : c
            )
        });
        return this;
    }

    addSectionComponents(text, thumbnailUrl) {
        this.components.push({
            type: 9,
            components: [
                {
                    type: 10,
                    content: String(text)
                }
            ],
            accessory: {
                type: 11,
                media: {
                    url: String(thumbnailUrl)
                }
            }
        });
        return this;
    }

    toJSON() {
        return {
            type: this.type,
            components: this.components
        };
    }
}

module.exports = { ContainerBuilder };
