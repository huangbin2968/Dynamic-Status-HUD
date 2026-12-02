export function createChangeSet(previous = [], current = []) {
    const before = new Map((previous || []).map(character => [character.id, character]));
    const after = new Map((current || []).map(character => [character.id, character]));
    const characters = [];
    let added = 0, updated = 0, removed = 0;
    for (const character of current || []) {
        const old = before.get(character.id);
        if (!old) {
            const labels = (character.items || []).map(item => item.label);
            added += labels.length || 1;
            characters.push({ id: character.id, isNew: true, addedFields: labels, updatedFields: [], removedFields: [], fieldChanges: labels.map(label => ({ label, type: "added" })) });
            continue;
        }
        const oldItems = new Map((old.items || []).map(item => [item.label, item.value]));
        const newItems = new Map((character.items || []).map(item => [item.label, item.value]));
        const addedFields = [], updatedFields = [], removedFields = [], fieldChanges = [];
        for (const [label, value] of newItems) {
            if (!oldItems.has(label)) { addedFields.push(label); fieldChanges.push({ label, type: "added" }); }
            else if (oldItems.get(label) !== value) { updatedFields.push(label); fieldChanges.push({ label, type: "updated" }); }
        }
        for (const label of oldItems.keys()) if (!newItems.has(label)) { removedFields.push(label); fieldChanges.push({ label, type: "removed" }); }
        added += addedFields.length; updated += updatedFields.length; removed += removedFields.length;
        if (fieldChanges.length || old.presence !== character.presence) characters.push({ id: character.id, isNew: false, addedFields, updatedFields, removedFields, fieldChanges, presenceChanged: old.presence !== character.presence });
    }
    for (const character of previous || []) if (!after.has(character.id)) removed++;
    return { added, updated, removed, characters };
}
