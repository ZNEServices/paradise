const { SlashCommandBuilder, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, TextDisplayBuilder, SeparatorBuilder } = require('discord.js');
const { request } = require('undici');
const whois = require('whois');

const doWhois = (ip) => {
    return Promise.race([
        new Promise((resolve) => {
            try {
                whois.lookup(ip, (err, data) => {
                    if (err || !data) resolve("whois is not available for this ip");
                    else resolve(data.toString());
                });
            } catch (e) {
                resolve("whois client error");
            }
        }),
        new Promise(resolve => setTimeout(() => resolve("whois lookup timed out."), 1800))
    ]);
};

const getBasicData = async (ip) => {
    try {
        const res = await request(`http://ip-api.com/json/${ip}?fields=status,message,query,continent,country,countryCode,regionName,city,zip,lat,lon,timezone,isp,org,as,mobile,proxy,hosting`);
        const data = await res.body.json();
        return data.status === 'success' ? data : null;
    } catch {
        return null;
    }
};

const generateBasicPanel = (basicData, ownerId) => {
    let currentTime = 'n/a';
    try { currentTime = new Date().toLocaleTimeString('en-us', { timeZone: basicData.timezone, hour: '2-digit', minute: '2-digit' }); } catch (e) {}

    const c = new ContainerBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ip lookup: ${basicData.query}`))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `> **location**\n` +
            `> continent: ${basicData.continent || 'n/a'}\n` +
            `> country: ${basicData.country || 'n/a'} (${basicData.countryCode || 'n/a'})\n` +
            `> region: ${basicData.regionName || 'n/a'}\n` +
            `> city: ${basicData.city || 'n/a'}\n` +
            `> zip: ${basicData.zip || 'n/a'}`
        ))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `> **network**\n` +
            `> isp: ${basicData.isp || 'n/a'}\n` +
            `> org: ${basicData.org || 'n/a'}\n` +
            `> as: ${basicData.as || 'n/a'}`
        ))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `> **geo & time**\n` +
            `> lat/lon: \`${basicData.lat}, ${basicData.lon}\`\n` +
            `> timezone: \`${basicData.timezone || 'n/a'}\`\n` +
            `> local time: \`${currentTime}\``
        ))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(
            `> **status**\n` +
            `> proxy/vpn: **${basicData.proxy ? 'yes' : 'no'}**\n` +
            `> hosting: **${basicData.hosting ? 'yes' : 'no'}**`
        ))
        .addActionRowComponents(new ActionRowBuilder().addComponents([
            new ButtonBuilder().setCustomId(`iplookup_basic_${basicData.query}_${ownerId}`).setLabel('basic stuff').setStyle(ButtonStyle.Success).setDisabled(true),
            new ButtonBuilder().setCustomId(`iplookup_whois_${basicData.query}_${ownerId}`).setLabel('who.is').setStyle(ButtonStyle.Secondary)
        ]));
    return [c.toJSON()];
};

const generateWhoisPanel = (ip, whoisData, ownerId) => {
    let cleanWhois = (whoisData || "").toString();
    if (cleanWhois.length > 3900) cleanWhois = cleanWhois.slice(0, 3900) + '\n...';
    
    const c = new ContainerBuilder()
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## whois data for ${ip}`))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`\`\`\`\n${cleanWhois}\n\`\`\``))
        .addActionRowComponents(new ActionRowBuilder().addComponents([
            new ButtonBuilder().setCustomId(`iplookup_basic_${ip}_${ownerId}`).setLabel('basic stuff').setStyle(ButtonStyle.Secondary),
            new ButtonBuilder().setCustomId(`iplookup_whois_${ip}_${ownerId}`).setLabel('who.is').setStyle(ButtonStyle.Success).setDisabled(true)
        ]));
    return [c.toJSON()];
};

module.exports = {
    buttons: ['iplookup_'],
    data: new SlashCommandBuilder()
        .setName('iplookup')
        .setDescription('looks up an ipv4 addr')
        .addStringOption(option => 
            option.setName('ip').setDescription('the ipv4 address to lookup').setRequired(true))
        .addBooleanOption(option =>
            option.setName('anonymous').setDescription('hides the result only for you (default: false)').setRequired(false))
        .setIntegrationTypes(0, 1)
        .setContexts(0, 1, 2),

    async execute(interaction) {
        const ip = interaction.options.getString('ip');
        const anonymous = interaction.options.getBoolean('anonymous') ?? false;
        const ownerId = interaction.user.id;

        if (!/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(ip)) {
            return interaction.reply({ content: 'that aint a valid ipv4 address nigga', flags:[MessageFlags.Ephemeral] });
        }

        if (anonymous) {
            await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });
            const basicData = await getBasicData(ip);
            if (!basicData) return interaction.editReply({ content: 'lookup failed.' });
            await interaction.editReply({ components: generateBasicPanel(basicData, ownerId), flags:[MessageFlags.IsComponentsV2] });
        } else {
            await interaction.reply({ content: 'hi', flags: [MessageFlags.Ephemeral] });
            await new Promise(r => setTimeout(r, 500));
            await interaction.deleteReply().catch(() => {});
            
            const basicData = await getBasicData(ip);
            if (!basicData) return interaction.followUp({ content: 'lookup failed.', flags: [MessageFlags.Ephemeral] });
            await interaction.followUp({ 
                components: generateBasicPanel(basicData, ownerId), 
                flags: [MessageFlags.IsComponentsV2] 
            });
        }
    },

    async executeButton(interaction) {
        try {
            const isOwner = interaction.user.id === interaction.customId.split('_')[3];
            
            if (isOwner) {
                await interaction.deferUpdate();
            } else {
                await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });
            }

            const parts = interaction.customId.split('_');
            const action = parts[1];
            const ip = parts[2];
            const targetOwnerId = isOwner ? parts[3] : interaction.user.id;

            let panel;
            if (action === 'basic') {
                const basicData = await getBasicData(ip);
                if (!basicData) return interaction.editReply({ content: 'lookup failed.', components: [] });
                panel = generateBasicPanel(basicData, targetOwnerId);
            } else if (action === 'whois') {
                const whoisData = await doWhois(ip);
                panel = generateWhoisPanel(ip, whoisData, targetOwnerId);
            }

            if (panel) {
                await interaction.editReply({ components: panel, flags: [MessageFlags.IsComponentsV2] });
            }
        } catch (error) {
            console.error('[iplookup button error]', error);
        }
    },

    getBasicData,
    doWhois,
    generateBasicPanel,
    generateWhoisPanel
};
