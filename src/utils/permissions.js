const { PermissionFlagsBits } = require('discord.js');

function ownerIds() {
  return String(process.env.OWNER_IDS || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

function isDeveloper(userId) {
  return ownerIds().includes(userId);
}

/**
 * Whitelisted = never punished by a protection module.
 * Guild owner, developers, the bot itself, whitelisted users/roles.
 */
function isWhitelisted(guild, settings, memberOrId) {
  const member =
    typeof memberOrId === 'string'
      ? guild.members.cache.get(memberOrId) || { id: memberOrId, roles: null }
      : memberOrId;

  if (!member) return false;
  if (member.id === guild.ownerId) return true;
  if (guild.client?.user && member.id === guild.client.user.id) return true;
  if (isDeveloper(member.id)) return true;

  const wl = (settings && settings.whitelist) || { users: [], roles: [] };
  if ((wl.users || []).includes(member.id)) return true;

  if (member.roles && member.roles.cache) {
    if (member.roles.cache.some((role) => (wl.roles || []).includes(role.id))) return true;
  }
  return false;
}

/** Can this member run administrative commands? Whitelisted members always can. */
function isStaff(member, settings) {
  if (!member) return false;
  if (isDeveloper(member.id)) return true;
  if (member.id === member.guild.ownerId) return true;
  if (settings && member.guild && isWhitelisted(member.guild, settings, member)) return true;
  return member.permissions.has(PermissionFlagsBits.ManageGuild) || member.permissions.has(PermissionFlagsBits.Administrator);
}

/**
 * Trusted = may control SENTRIX itself (whitelist, modules, config).
 * Administrator permission alone is NOT enough: only the server owner, the
 * bot developer and whitelisted users/roles count.
 */
function isTrusted(member, settings) {
  if (!member) return false;
  if (isDeveloper(member.id)) return true;
  if (member.guild && member.id === member.guild.ownerId) return true;
  if (settings && member.guild && isWhitelisted(member.guild, settings, member)) return true;
  return false;
}

/** Human readable list of permissions a member has that are dangerous. */
function dangerousPermissions(member) {
  const perms = [
    ['Administrator', PermissionFlagsBits.Administrator],
    ['ManageGuild', PermissionFlagsBits.ManageGuild],
    ['ManageRoles', PermissionFlagsBits.ManageRoles],
    ['ManageChannels', PermissionFlagsBits.ManageChannels],
    ['ManageWebhooks', PermissionFlagsBits.ManageWebhooks],
    ['BanMembers', PermissionFlagsBits.BanMembers],
    ['KickMembers', PermissionFlagsBits.KickMembers],
    ['ManageMessages', PermissionFlagsBits.ManageMessages],
  ];
  return perms.filter(([, bit]) => member.permissions.has(bit)).map(([name]) => name);
}

module.exports = { ownerIds, isDeveloper, isWhitelisted, isTrusted, isStaff, dangerousPermissions };
