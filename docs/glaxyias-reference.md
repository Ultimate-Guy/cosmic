# GLAXYIAS reference review

The user asked us to consult [GLAXYIAS](https://github.com/GLAXYIAS/glaxyias.github.io) when looking for relevant updates or new ideas for Cosmic. Review recent public changes when working on related Cosmic features. This is a reference for product ideas, not a dependency, fork, or automatic sync. Its published license restricts reuse, so do not copy its code or assets.

Reviewed through `0edea4aa100a7fc7fb91f72df0554f52b0784dcf`. Ideas worth evaluating independently:

- Load older chat messages on demand, and request only new messages during polling. Avoid redrawing unaffected messages while someone is reading or typing.
- Distinguish sign-in service failures from invalid credentials. Reserve “wrong password” for explicit credential rejection.
- Let users choose a public `@handle` separately from their login name, if Cosmic needs better mentions and profile links. Consider abuse controls and existing accounts before making it required.
