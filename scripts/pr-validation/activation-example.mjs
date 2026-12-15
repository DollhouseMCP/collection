// A v2 usage prompt can name the element itself or a member of an ensemble.
// Match the command and its target, not incidental mentions of "activate".
const promptPrefix = /^(?:[-*] )?(?:ask )?["“`]?/i;
const activation = /^(?:immediately )?(?:read or )?activate the `?([a-z0-9_-]+)`? Dollhouse ([a-z]+)(?=[\s."`”!?]|$)/i;

export function hasActivationExample(metadata, body) {
  if (metadata?.format_version !== 'v2' || typeof body !== 'string') {
    return false;
  }

  const targets = new Set([`${metadata.type}:${metadata.name}`]);
  if (metadata.type === 'ensemble' && Array.isArray(metadata.elements)) {
    for (const member of metadata.elements) {
      if (member?.element_type && member.element_name) {
        targets.add(`${member.element_type}:${member.element_name}`);
      }
    }
  }

  return body.split('\n').some(line => {
    const match = activation.exec(line.trim().replace(promptPrefix, ''));
    return match !== null && targets.has(`${match[2]}:${match[1]}`);
  });
}
