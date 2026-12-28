const { Events, ContainerBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, MessageFlags, SeparatorBuilder } = require('discord.js');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const fetch = require('node-fetch');
const { getPremiumLevel } = require('../utils/premium_manager');

const TMAIL_CHANNEL_ID = '1507882196814528573';
const API_BASE = 'https://api.mail.tm';

const statePath = path.join(process.cwd(), 'data', 'user', 'temp_mails.json');
const msgPath = path.join(process.cwd(), 'data', 'tempmail_message.json');

const readJson = (p) => { try { if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); } catch {} return {}; };
const writeJson = (p, d) => { try { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(d, null, 2)); } catch(e) {} };

async function getDomain() {
    const res = await fetch(`${API_BASE}/domains?page=1`);
    if (!res.ok) throw new Error('failed to fetch domains');
    const data = await res.json();
    if (!data['hydra:member'] || data['hydra:member'].length === 0) throw new Error('no domains available');
    return data['hydra:member'][0].domain;
}

async function createAccount(address, password) {
    const res = await fetch(`${API_BASE}/accounts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address, password })
    });
    if (!res.ok) throw new Error('failed to create account');
    return await res.json();
}

async function getToken(address, password) {
    const res = await fetch(`${API_BASE}/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ address, password })
    });
    if (!res.ok) throw new Error('failed to get token');
    const data = await res.json();
    return data.token;
}

async function getMessages(token) {
    const res = await fetch(`${API_BASE}/messages?page=1`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) throw new Error('failed to fetch messages');
    return await res.json();
}

async function readMessage(token, id) {
    const res = await fetch(`${API_BASE}/messages/${id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) throw new Error('failed to fetch message');
    return await res.json();
}

async function deleteAccount(id, token) {
    const res = await fetch(`${API_BASE}/accounts/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
    });
    return res.ok;
}

const buildMainPanel = () => {
    return new ContainerBuilder()
        .addTextDisplayComponents(td => td.setContent(
            `## rynzen disposable mail\ntuffest tempmails ever!!!\n\nfree users get 1 email, plus gets 2, premium/tuffest gets 3.`
        ))
        .addSeparatorComponents(new SeparatorBuilder().setDivider(true))
        .addActionRowComponents(r => r.addComponents(
            new ButtonBuilder().setCustomId('tmail_gen').setLabel('generate email').setStyle(ButtonStyle.Success),
            new ButtonBuilder().setCustomId('tmail_manage').setLabel('manage emails').setStyle(ButtonStyle.Primary)
        ));
};

async function ensurePanel(client) {
    if (!client.isReady()) return;
    try {
        const channel = await client.channels.fetch(TMAIL_CHANNEL_ID);
        if (!channel || !channel.isTextBased()) return;
        
        let msgState = readJson(msgPath);
        if (msgState.messageId) {
            try {
                const existingMsg = await channel.messages.fetch(msgState.messageId);
                await existingMsg.edit({ components: [buildMainPanel()], flags: [MessageFlags.IsComponentsV2] });
                return;
            } catch (e) {
                // message deleted or not found
            }
        }
        
        const newMsg = await channel.send({ components: [buildMainPanel()], flags: [MessageFlags.IsComponentsV2] });
        writeJson(msgPath, { messageId: newMsg.id });
    } catch (e) {
        console.error('failed to create temp mail panel:', e);
    }
}

module.exports = (client) => {
    client.on(Events.ClientReady, () => {
        ensurePanel(client);
    });

    client.on(Events.InteractionCreate, async (i) => {
        if (!i.isButton() && !i.isStringSelectMenu()) return;
        if (!i.customId.startsWith('tmail_')) return;

        const db = readJson(statePath);
        db[i.user.id] ??= [];
        const userMails = db[i.user.id];

        try {
            if (i.customId === 'tmail_gen') {
                const prem = getPremiumLevel(i.user.id);
                const internalLevel = prem.internalLevel;
                let max = 1;
                if (internalLevel === 'plus') max = 2;
                else if (internalLevel === 'premium' || internalLevel === 'tuffest') max = 3;

                if (userMails.length >= max) {
                    return i.reply({ content: `u already hit your limit of ${max} email(s) lil bro. delete one or upgrade to get more.`, flags: [MessageFlags.Ephemeral] });
                }

                let customPrefix = null;
                const { ModalBuilder, TextInputBuilder, TextInputStyle, ActionRowBuilder } = require('discord.js');
                if (internalLevel === 'plus' || internalLevel === 'premium' || internalLevel === 'tuffest') {
                    const modal = new ModalBuilder().setCustomId('tmail_custom_modal').setTitle('custom email prefix');
                    modal.addComponents(new ActionRowBuilder().addComponents(
                        new TextInputBuilder().setCustomId('prefix').setLabel('enter custom prefix (leave blank for rnd)').setStyle(TextInputStyle.Short).setRequired(false)
                    ));
                    await i.showModal(modal);
                    try {
                        const sub = await i.awaitModalSubmit({ time: 60000 });
                        customPrefix = sub.fields.getTextInputValue('prefix').replace(/[^a-zA-Z0-9_-]/g, '').toLowerCase() || null;
                        await sub.deferReply({ flags: [MessageFlags.Ephemeral] });
                        i = sub;
                    } catch { return; }
                } else {
                    await i.deferReply({ flags: [MessageFlags.Ephemeral] });
                }

                try {
                    const domain = await getDomain();
                    const address = `${customPrefix || 'rnze_' + crypto.randomBytes(3).toString('hex')}@${domain}`;
                    const password = crypto.randomBytes(8).toString('hex');
                    
                    const acc = await createAccount(address, password);
                    userMails.push({ id: acc.id, address, password });
                    writeJson(statePath, db);

                    await i.editReply({ content: `generated successfully.\n\n**email:** \`${address}\`\n\n⚠️ **WARNING:** these emails might go boom anytime, or someone might take them. be care full!!!` });
                } catch (err) {
                    await i.editReply({ content: 'api failed while creating your email. if u used a custom prefix, it might already be taken. try again later.' });
                }
            }

            else if (i.customId === 'tmail_manage') {
                if (userMails.length === 0) {
                    return i.reply({ content: 'u dont even have any emails generated idiot.', flags: [MessageFlags.Ephemeral] });
                }

                const select = new StringSelectMenuBuilder()
                    .setCustomId('tmail_select')
                    .setPlaceholder('select an email to view inbox');
                
                select.addOptions(userMails.map(m => ({ label: m.address, value: m.id })));

                await i.reply({
                    content: 'select an email to check its inbox or delete it.',
                    components: [new ActionRowBuilder().addComponents(select)],
                    flags: [MessageFlags.Ephemeral]
                });
            }

            else if (i.customId === 'tmail_select' || i.customId.startsWith('tmail_refresh_')) {
                const accId = i.customId === 'tmail_select' ? i.values[0] : i.customId.split('_')[2];
                const mailData = userMails.find(m => m.id === accId);
                
                if (!mailData) return i.reply({ content: 'couldnt find that email in your data.', flags: [MessageFlags.Ephemeral] });

                if (!i.deferred && !i.replied) await i.deferUpdate();

                try {
                    const token = await getToken(mailData.address, mailData.password);
                    const messagesData = await getMessages(token);
                    const messages = messagesData['hydra:member'] || [];

                    let content = `**inbox for \`${mailData.address}\`**\n`;
                    if (messages.length === 0) {
                        content += 'no messages received yet. refresh in a bit.';
                    } else {
                        content += `found ${messages.length} messages. select one below to read it.`;
                    }

                    const components = [];
                    
                    if (messages.length > 0) {
                        const readSelect = new StringSelectMenuBuilder()
                            .setCustomId(`tmail_read_${accId}`)
                            .setPlaceholder('read a message...');
                        
                        readSelect.addOptions(messages.slice(0, 25).map(m => ({
                            label: m.subject.slice(0, 50) || 'no subject',
                            description: `from: ${m.from.address}`.slice(0, 100),
                            value: m.id
                        })));
                        components.push(new ActionRowBuilder().addComponents(readSelect));
                    }

                    components.push(new ActionRowBuilder().addComponents(
                        new ButtonBuilder().setCustomId(`tmail_refresh_${accId}`).setLabel('refresh inbox').setStyle(ButtonStyle.Primary),
                        new ButtonBuilder().setCustomId(`tmail_delete_${accId}`).setLabel('delete email').setStyle(ButtonStyle.Danger)
                    ));

                    await i.editReply({ content, components });
                } catch (err) {
                    await i.editReply({ content: 'failed to connect to mail server or get your inbox.', components: [] });
                }
            }

            else if (i.customId.startsWith('tmail_read_')) {
                const accId = i.customId.split('_')[2];
                const msgId = i.values[0];
                const mailData = userMails.find(m => m.id === accId);
                
                if (!mailData) return i.reply({ content: 'couldnt find that email.', flags: [MessageFlags.Ephemeral] });
                
                await i.deferUpdate();

                try {
                    const token = await getToken(mailData.address, mailData.password);
                    const msg = await readMessage(token, msgId);
                    
                    const { AttachmentBuilder } = require('discord.js');
                    const textContent = msg.text || 'no text content available';
                    const truncated = textContent.length > 3000 ? textContent.slice(0, 3000) + '... (truncated. full email attached below)' : textContent;

                    const content = `**from:** \`${msg.from.address}\`\n**subject:** ${msg.subject || 'none'}\n**date:** <t:${Math.floor(new Date(msg.createdAt).getTime() / 1000)}:f>\n\n**message:**\n\`\`\`\n${truncated}\n\`\`\``;
                    const backBtn = new ButtonBuilder()
                        .setCustomId(`tmail_refresh_${accId}`)
                        .setLabel('back to inbox')
                        .setStyle(ButtonStyle.Secondary);

                    const replyPayload = { content, components: [new ActionRowBuilder().addComponents(backBtn)] };
                    
                    if (textContent.length > 3000) {
                        const buffer = Buffer.from(textContent, 'utf8');
                        const attachment = new AttachmentBuilder(buffer, { name: 'full_email.txt' });
                        replyPayload.files = [attachment];
                    }

                    await i.editReply(replyPayload);
                } catch (err) {
                    await i.editReply({ content: 'failed to read that message.', components: [] });
                }
            }

            else if (i.customId.startsWith('tmail_delete_')) {
                const accId = i.customId.split('_')[2];
                const mailIndex = userMails.findIndex(m => m.id === accId);
                
                if (mailIndex === -1) return i.reply({ content: 'email already deleted or not yours.', flags: [MessageFlags.Ephemeral] });
                
                const mailData = userMails[mailIndex];
                await i.deferUpdate();

                try {
                    const token = await getToken(mailData.address, mailData.password);
                    await deleteAccount(mailData.id, token);
                } catch (err) {
                    // ignore if api fails, just delete it locally
                }

                userMails.splice(mailIndex, 1);
                writeJson(statePath, db);

                await i.editReply({ content: `deleted \`${mailData.address}\` successfully. your slot is freed up now gng.`, components: [] });
            }

        } catch (globalErr) {
            console.error('tempmail interaction error:', globalErr);
            if (!i.replied && !i.deferred) {
                await i.reply({ content: 'something broke hard. tell the dev.', flags: [MessageFlags.Ephemeral] }).catch(() => {});
            } else {
                await i.editReply({ content: 'something broke hard. tell the dev.', components: [] }).catch(() => {});
            }
        }
    });
};
