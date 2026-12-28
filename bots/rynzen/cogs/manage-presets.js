const { SlashCommandBuilder, ContainerBuilder, StringSelectMenuBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ModalBuilder, TextInputBuilder, TextInputStyle, ComponentType, MessageFlags } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');

const presetsDir = path.join(process.cwd(), 'data', 'user', 'presets');

const getUserPresets = (userId) => {
    const userDir = path.join(presetsDir, userId);
    if (!fs.existsSync(userDir)) return [];
    return fs.readdirSync(userDir)
        .filter(file => file.endsWith('.txt'))
        .map(file => file.slice(0, -4));
};

const getPresetContent = (userId, name) => {
    const filePath = path.join(presetsDir, userId, `${name}.txt`);
    if (!fs.existsSync(filePath)) return '';
    return fs.readFileSync(filePath, 'utf-8');
};

const savePreset = (userId, name, content) => {
    const userDir = path.join(presetsDir, userId);
    fs.mkdirSync(userDir, { recursive: true });
    const filePath = path.join(userDir, `${name}.txt`);
    fs.writeFileSync(filePath, content.slice(0, 1967));
};

const deletePreset = (userId, name) => {
    const filePath = path.join(presetsDir, userId, `${name}.txt`);
    if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
    }
};

const createManagerContainer = (presets, selectedPresetName, userId) => {
    const container = new ContainerBuilder()
        .addTextDisplayComponents(td => td.setContent('**manage ur presets**\nselect a preset to edit or delete it or create a new one'));

    if (selectedPresetName) {
        const content = getPresetContent(userId, selectedPresetName);
        container.addSeparatorComponents()
            .addTextDisplayComponents(td => td.setContent(`**preview: ${selectedPresetName}**\n\`\`\`\n${content.slice(0, 500)}${content.length > 500 ? '...' : ''}\n\`\`\``));
    }

    container.addSeparatorComponents();

    if (presets.length > 0) {
        const selectMenu = new StringSelectMenuBuilder().setCustomId('preset_select').setPlaceholder('select a preset...').addOptions(presets.map(p => ({ label: p, value: p })));
        container.addActionRowComponents(row => row.addComponents(selectMenu));
    }

    const newButton = new ButtonBuilder().setCustomId('preset_new').setLabel('new').setStyle(ButtonStyle.Success);
    const editButton = new ButtonBuilder().setCustomId('preset_edit').setLabel('edit').setStyle(ButtonStyle.Primary).setDisabled(!selectedPresetName);
    const deleteButton = new ButtonBuilder().setCustomId('preset_delete').setLabel('delete').setStyle(ButtonStyle.Danger).setDisabled(!selectedPresetName);
    
    container.addActionRowComponents(row => row.addComponents(newButton, editButton, deleteButton));

    return container;
};

module.exports = {
    data: new SlashCommandBuilder()
        .setName('manage-presets')
        .setDescription('save edit or delete ur custom raid presets')
        .addBooleanOption(option => option.setName('anonymous').setDescription('show this panel only to u default is true'))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),
    
    async execute(interaction) {
        const isAnonymous = interaction.options.getBoolean('anonymous') ?? true;
        let selectedPreset = null;
        const userPresets = getUserPresets(interaction.user.id);
        const managerContainer = createManagerContainer(userPresets, selectedPreset, interaction.user.id);

        const res = await interaction.reply({
            components: [managerContainer],
            flags: [MessageFlags.IsComponentsV2, ...(isAnonymous ? [MessageFlags.Ephemeral] : [])],
            withResponse: true
        });
        const response = res.resource.message;
        const collector = response.createMessageComponentCollector({ time: 600_000 });

        const refreshPanel = async (interactionObject) => {
            const presets = getUserPresets(interaction.user.id);
            const container = createManagerContainer(presets, selectedPreset, interaction.user.id);
            const method = interactionObject.deferred || interactionObject.replied ? 'editReply' : 'reply';

            await interactionObject[method]({
                components: [container],
                flags: [MessageFlags.IsComponentsV2, ...(isAnonymous ? [MessageFlags.Ephemeral] : [])],
            });
        };

        collector.on('collect', async i => {
            if (i.user.id !== interaction.user.id) {
                await i.reply({ content: `this aint for u lol`, flags: [MessageFlags.Ephemeral] });
                return;
            }
            
            if (i.isStringSelectMenu() && i.customId === 'preset_select') {
                await i.deferUpdate();
                selectedPreset = i.values[0];
            } else if (i.isButton()) {
                if (i.customId === 'preset_delete') {
                    await i.deferUpdate();
                    if (selectedPreset) {
                        deletePreset(i.user.id, selectedPreset);
                        selectedPreset = null;
                    }
                } else if (i.customId === 'preset_new' || i.customId === 'preset_edit') {
                    const isEditing = i.customId === 'preset_edit';
                    const modal = new ModalBuilder().setCustomId(`preset_modal_${isEditing}`).setTitle(isEditing ? `edit preset: ${selectedPreset}` : 'new preset');
                    
                    const nameInput = new TextInputBuilder().setCustomId('preset_name').setLabel('preset name (max 10 chars)').setStyle(TextInputStyle.Short).setMaxLength(10).setRequired(true);
                    const contentInput = new TextInputBuilder().setCustomId('preset_content').setLabel('preset content (max 1967 chars)').setStyle(TextInputStyle.Paragraph).setMaxLength(1967).setRequired(true);

                    if (isEditing && selectedPreset) {
                        nameInput.setValue(selectedPreset);
                        contentInput.setValue(getPresetContent(i.user.id, selectedPreset));
                    }
                    
                    modal.addComponents(new ActionRowBuilder().addComponents(nameInput), new ActionRowBuilder().addComponents(contentInput));
                    await i.showModal(modal);

                    try {
                        const modalSubmit = await i.awaitModalSubmit({ time: 300_000 });
                        await modalSubmit.deferUpdate();
                        const newName = modalSubmit.fields.getTextInputValue('preset_name');
                        const newContent = modalSubmit.fields.getTextInputValue('preset_content');

                        if (isEditing && selectedPreset && newName !== selectedPreset) {
                            deletePreset(i.user.id, selectedPreset);
                        }
                        
                        savePreset(i.user.id, newName, newContent);
                        selectedPreset = newName;
                    } catch(e) { /* timeout */ }
                }
            }
            await refreshPanel(interaction);
        });
        
        collector.on('end', () => {
            interaction.editReply({ components: [], content: 'preset manager expired' }).catch(() => {});
        });
    }
};
