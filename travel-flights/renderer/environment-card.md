# Travel-flight accepted r1 collection

| Aspect | Summary |
| --- | --- |
| Task | Choose an eligible flight, replace a booking safely, or allocate scarce early departures. |
| Agents | Four roles in each world divide request, policy, booking and payment responsibilities. |
| Observations | Owner-labelled lawful observations; hidden controller-only state is excluded. |
| Actions | Saved joint booking operations are replayed without generating a new strategy. |
| Communication | Ideal shared observations before ACT; no recorded dialogue or message events. |
| Dynamics | Quotes, authorization, insurance availability, delayed refunds and simultaneous reservations follow the source world. |
| Turns | E039 allows five joint rounds; E112 and E115 allow four. |
| Reward | The saved policy reaches the original binary goal in all eight configured cases per world. |

**Configurable:** Eight recorded configurations per supported r1 world. The renderer accepts only the three pinned world hashes.

Detailed source cards: [E039](cards/E039.md), [E112](cards/E112.md), [E115](cards/E115.md). These are CPU demonstrations, not successful language-model gameplay. A GIF shows a selected episode, not the entire verification domain.
