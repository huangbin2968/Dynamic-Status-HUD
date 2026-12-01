# Group member picker

The character editor now offers a member selector populated from the active group.
Selecting a member copies its avatar filename into the explicit host member binding
and previews the corresponding avatar. Choosing "不绑定 / 解除绑定" clears it.
If no group members are available, the manual filename field remains usable.

A binding already assigned to another status character in the same chat is rejected
with a clear message. The check is scoped to the current HUD state and does not
change the host application's group membership.
