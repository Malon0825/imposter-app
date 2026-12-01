use super::{Game, Role};
use serde::Serialize;

#[derive(Serialize)]
pub(super) struct ScoreRecap<'a> {
    before: i32,
    after: i32,
    lines: Vec<RecapLine<'a>>,
}

#[derive(Serialize)]
struct RecapLine<'a> {
    kind: &'static str,
    label: &'static str,
    points: i32,
    #[serde(skip_serializing_if = "Option::is_none")]
    card: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    from: Option<&'a str>,
}

impl<'a> RecapLine<'a> {
    fn new(kind: &'static str, label: &'static str, points: i32) -> Self {
        Self {
            kind,
            label,
            points,
            card: None,
            from: None,
        }
    }
}

impl Game {
    /// The public ledger uses settled points and role outcomes, never ballot
    /// targets, unplayed cards, or the identity of anyone who filed a report.
    pub(super) fn score_recap(&self, id: &str) -> Option<ScoreRecap<'_>> {
        let round = &self.round;
        let score = round.scores.get(id)?;
        let role = round.cast.as_ref()?.roles.get(id)?;
        let facts = round.cast_facts.unwrap_or_default();
        let award = score.original_award;
        let correct = round.original.get(id) == Some(&round.imposter);
        let draw = round.cards.draw_costs.get(id).copied().unwrap_or(0);
        let mut lines = Vec::new();

        if draw > 0 {
            lines.push(RecapLine::new("draw", "Paid draw", -draw));
        }
        if award.voided {
            let label = match role {
                Role::Accomplice => "Spotted by the Detective · no role points",
                Role::Decoy if facts.bait_decoy => "Convicted by the room · no role points",
                _ => "Spotted by the Imposter · no role points",
            };
            lines.push(RecapLine::new("wrong-pick", label, 0));
        } else {
            let (kind, label) = match role {
                Role::Imposter | Role::Accomplice if facts.escaped => ("role", "Imposter escaped"),
                Role::Imposter | Role::Accomplice => ("role", "Imposter caught"),
                Role::Detective if correct => ("pick", "Correct Imposter pick"),
                Role::Detective => ("wrong-pick", "Wrong Imposter pick"),
                _ if correct => ("pick", "Correct Imposter vote"),
                _ => ("wrong-pick", "Wrong Imposter vote"),
            };
            lines.push(RecapLine::new(kind, label, award.base));
            match role {
                Role::Detective => {
                    let (kind, label) = if facts.accomplice_caught {
                        ("side-pick", "Correct Accomplice pick")
                    } else {
                        ("wrong-pick", "Wrong Accomplice pick")
                    };
                    lines.push(RecapLine::new(kind, label, award.bonus));
                }
                Role::Imposter if award.bonus > 0 => {
                    if facts.pair_bonus() {
                        lines.push(RecapLine::new("role", "Found their Accomplice", 1));
                    }
                    if facts.decoy_caught {
                        lines.push(RecapLine::new("role", "Spotted the Decoy", 1));
                    }
                }
                Role::Accomplice if award.bonus > 0 => {
                    lines.push(RecapLine::new(
                        "role",
                        "Identified by the Imposter",
                        award.bonus,
                    ));
                }
                Role::Decoy if award.bonus > 0 => {
                    let label = if facts.bait_decoy {
                        "Drew a vote"
                    } else {
                        "Imposter caught"
                    };
                    lines.push(RecapLine::new("role", label, award.bonus));
                }
                Role::Judge if round.judge_tiebreak => {
                    lines.push(RecapLine::new(
                        "role",
                        "Broke the tie for the Imposter vote",
                        0,
                    ));
                }
                _ => {}
            }
        }
        if award.bluff > 0 {
            lines.push(RecapLine::new(
                "role",
                "Perfect bluff · no votes against them",
                award.bluff,
            ));
        }
        if round.stakes.get(id).is_some_and(|&stake| stake > 0) {
            let label = match award.bet.cmp(&0) {
                std::cmp::Ordering::Greater => "Winning bet",
                std::cmp::Ordering::Less => "Lost bet",
                std::cmp::Ordering::Equal => "Bet paid nothing",
            };
            lines.push(RecapLine::new("bet", label, award.bet));
        }

        for effect in score.adjustments.iter().chain(&score.cards) {
            match effect.card.as_str() {
                "bounty" => lines.push(RecapLine::new(
                    "bounty",
                    "Bounty · leader lost",
                    effect.points,
                )),
                "underdog" => lines.push(RecapLine::new(
                    "bet",
                    "Underdog · winning bet bonus",
                    effect.points,
                )),
                card => {
                    let from = (!effect.from.is_empty() && effect.from != id)
                        .then_some(effect.from.as_str());
                    if let Some(line) = lines
                        .iter_mut()
                        .find(|l| l.card == Some(card) && l.from == from)
                    {
                        line.points += effect.points;
                    } else {
                        lines.push(RecapLine {
                            kind: "card",
                            label: "",
                            points: effect.points,
                            card: Some(card),
                            from,
                        });
                    }
                }
            }
        }

        // A round can have a loss greater than the player can pay. Show that
        // explicitly so the sum of the receipts matches the standings change.
        let raw = score.before
            + score.base
            + score.bonus
            + score.bet
            + score.bluff
            + score.cards.iter().map(|line| line.points).sum::<i32>();
        if raw < 0 {
            lines.push(RecapLine::new(
                "adjustment",
                "Score can’t go below zero",
                -raw,
            ));
        }
        if round.report_penalties.contains_key(id) {
            let label = if score.penalty == 0 {
                "Report deduction · already at zero"
            } else {
                "Report deduction"
            };
            lines.push(RecapLine::new("report", label, -score.penalty));
        }

        let before = score.before + draw;
        debug_assert_eq!(
            before + lines.iter().map(|l| l.points).sum::<i32>(),
            score.after
        );
        Some(ScoreRecap {
            before,
            after: score.after,
            lines,
        })
    }
}
