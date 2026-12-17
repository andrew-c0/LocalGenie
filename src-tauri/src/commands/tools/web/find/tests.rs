use super::*;

fn body_of(search: Search) -> (String, usize, usize) {
    match search {
        Search::Passages {
            body,
            remaining,
            next,
        } => (body, remaining, next),
        Search::NoMatch => panic!("expected passages"),
    }
}

fn page_lines(count: usize) -> String {
    (1..=count)
        .map(|n| format!("Line {n} of the page"))
        .collect::<Vec<_>>()
        .join("\n")
}

/// `search` of a page with no document links.
fn search(text: &str, find: &str, from: usize, budget: usize) -> Search {
    super::search(text, find, from, budget, &[])
}

fn long_line(marker: &str, chars: usize) -> String {
    format!("{marker}{}", "x".repeat(chars - marker.chars().count()))
}

/// `count` entries, each one line of a long listing with a document link, as the markdown reads.
fn listing(count: usize) -> String {
    (1..=count)
        .map(|n| {
            let url = format!(
                "https://www.primaria-iasi.ro/dm_iasi/portal.nsf/atasament/{n:032x}/$FILE/Licitatie%20Decebal.pdf?Open"
            );
            format!(
                "- Licitatie Decebal nr. {n}, [anunt {n}]({url}) {}",
                "text ".repeat(70)
            )
        })
        .collect::<Vec<_>>()
        .join("\n")
}

#[test]
fn a_long_context_line_is_left_out_and_stops_the_context_on_its_side() {
    let text = format!(
        "far before\n{}\nnear before\nTARGET\nnear after\n{}\nfar after",
        long_line("L", 210),
        long_line("M", 250)
    );
    let (body, _, _) = body_of(search(&text, "target", 0, 2000));
    assert!(body.contains("near before"), "{body}");
    assert!(body.contains("near after"), "{body}");
    assert!(!body.contains("far before"), "{body}");
    assert!(!body.contains("LLL"), "{body}");
    assert!(!body.contains("MMM"), "{body}");
    assert!(!body.contains("far after"), "{body}");
}

#[test]
fn a_context_line_of_exactly_the_limit_is_kept() {
    let text = format!("{}\nTARGET\n", long_line("E", 200));
    let (body, _, _) = body_of(search(&text, "target", 0, 2000));
    assert!(body.contains(&long_line("E", 200)), "{body}");
}

#[test]
fn a_matching_line_longer_than_the_context_limit_is_kept_whole() {
    let text = format!("before\n{}\nafter\n", long_line("TARGET ", 400));
    let (body, _, _) = body_of(search(&text, "target", 0, 2000));
    assert!(body.contains(&long_line("TARGET ", 400)), "{body}");
    assert!(body.contains("before") && body.contains("after"), "{body}");
}

#[test]
fn six_long_entries_fit_a_4000_budget_with_their_file_links() {
    let (compact, files) = links::compact(&listing(6));
    assert_eq!(files.len(), 6);
    let Search::Passages {
        body, remaining, ..
    } = super::search(&compact, "licitatie", 0, 4000, &files)
    else {
        panic!("expected passages");
    };
    assert_eq!(remaining, 0, "{body}");
    assert!(
        body.chars().count() <= 4000,
        "{} chars",
        body.chars().count()
    );
    for n in 1..=6 {
        assert!(body.contains(&format!("nr. {n},")), "entry {n}: {body}");
    }
    assert!(body.contains("\n\nFile links:\n"), "{body}");
    for file in &files {
        assert!(
            body.contains(&format!("file:{} = {}", file.id, file.url)),
            "{body}"
        );
    }
    assert!(body.ends_with(&format!("= {}", files[5].url)), "{body}");
}

#[test]
fn the_file_links_list_names_only_the_addresses_the_passages_show() {
    let text = format!(
        "first [a](https://example.org/atasament/{}/one.pdf?Open)\n{}\nsecond [b](https://example.org/atasament/{}/two.pdf?Open)\n{}",
        "1".repeat(40),
        "filler line\n".repeat(10),
        "2".repeat(40),
        "more\n".repeat(10),
    );
    let (compact, files) = links::compact(&text);
    assert_eq!(files.len(), 2);
    let Search::Passages {
        body, remaining, ..
    } = super::search(&compact, "first", 0, 2000, &files)
    else {
        panic!("expected passages");
    };
    assert_eq!(remaining, 0, "{body}");
    assert!(body.contains(&files[0].url), "{body}");
    assert!(!body.contains(&files[1].url), "{body}");
}

#[test]
fn a_file_link_list_never_takes_the_passages_away_and_never_exceeds_the_budget() {
    let text = listing(12);
    let (compact, files) = links::compact(&text);
    for budget in [200, 500, 1000, 2000, 4000] {
        let Search::Passages { body, .. } = super::search(&compact, "licitatie", 0, budget, &files)
        else {
            panic!("expected passages");
        };
        assert!(
            body.chars().count() <= budget,
            "{budget}: {} chars",
            body.chars().count()
        );
        if budget >= 2000 {
            assert!(body.contains("[at "), "{budget}: {body}");
        }
    }
}

#[test]
fn a_marker_given_as_the_find_term_matches_its_line_as_plain_text() {
    let text = format!(
        "- [anunt](https://example.org/atasament/{}/anunt.pdf?Open)\nother line",
        "3".repeat(40)
    );
    let (compact, files) = links::compact(&text);
    let find = links::marker(&files[0].id);
    let (body, _, _) = match super::search(&compact, &find, 0, 2000, &files) {
        Search::Passages {
            body,
            remaining,
            next,
        } => (body, remaining, next),
        Search::NoMatch => panic!("expected passages"),
    };
    assert!(body.starts_with("[at 0]\n- [anunt](file:"), "{body}");
}

#[test]
fn matching_ignores_case_and_diacritics_both_ways() {
    let text = "Prețul final este de 36 Lei.\nAlt rând fără nimic.";
    for find in ["pret", "PRET", "preț", "Preţ"] {
        let (body, _, _) = body_of(search(text, find, 0, 1000));
        assert!(body.contains("Prețul final"), "{find}: {body}");
    }
    let plain = "Pret mic.\nAltceva.";
    let (body, _, _) = body_of(search(plain, "preț", 0, 1000));
    assert!(body.contains("Pret mic"), "{body}");
}

#[test]
fn romanian_letters_match_their_plain_forms() {
    let text = "Șoseaua și țara, ăsta, îmbrăcat, â.\nRest.";
    for find in ["soseaua", "ŞOSEAUA", "tara", "asta", "imbracat", "ta"] {
        let (body, _, _) = body_of(search(text, find, 0, 1000));
        assert!(body.contains("Șoseaua"), "{find}: {body}");
    }
}

#[test]
fn a_combining_mark_in_the_page_does_not_break_the_match() {
    // "pre" + combining acute + "t" + combining breve on the next letter.
    let text = "Cu\u{301} pret\u{306}a mare.\nAltceva";
    let (body, _, _) = body_of(search(text, "pret", 0, 1000));
    assert!(body.contains("mare"), "{body}");
}

#[test]
fn a_passage_is_headed_by_the_offset_it_starts_at() {
    let text = format!("{}\nTarget here.\n{}", page_lines(5), page_lines(5));
    let (body, remaining, next) = body_of(search(&text, "target", 0, 1000));
    let head = text.find("Line 4").expect("line 4");
    let expected = "Line 4 of the page\nLine 5 of the page\nTarget here.\nLine 1 of the page\nLine 2 of the page";
    assert_eq!(body, format!("[at {head}]\n{expected}"));
    assert_eq!(remaining, 0);
    assert_eq!(next, head + expected.chars().count());
}

#[test]
fn each_side_keeps_two_non_blank_lines_of_context() {
    let text = "one\ntwo\nthree\nfour\nTARGET\nsix\nseven\neight\nnine";
    let (body, _, _) = body_of(search(text, "target", 0, 1000));
    assert_eq!(body, "[at 8]\nthree\nfour\nTARGET\nsix\nseven");
}

#[test]
fn blank_lines_do_not_count_as_context() {
    let text = "x0\n\n\n\n\n\n\n\nx1\n\n\n\n\n\nTARGET\n\n\n\n\n\ny1\n\n\n\n\n\nz1\n\n\n\n\n\nw1";
    let (body, _, _) = body_of(search(text, "target", 0, 1000));
    assert!(body.contains("x0") && body.contains("x1"), "{body}");
    assert!(body.contains("y1") && body.contains("z1"), "{body}");
    assert!(!body.contains("w1"), "{body}");
}

#[test]
fn overlapping_contexts_merge_into_one_passage() {
    let text = format!(
        "{}\nHit alpha\nmid\nHit beta\n{}",
        page_lines(2),
        page_lines(2)
    );
    let (body, remaining, _) = body_of(search(&text, "hit", 0, 1000));
    assert_eq!(body.matches("[at ").count(), 1, "{body}");
    assert!(body.contains("Hit alpha") && body.contains("Hit beta"));
    assert_eq!(remaining, 0);
}

#[test]
fn distant_matches_are_separate_passages() {
    let filler = "filler line\n".repeat(10);
    let text = format!("Match one\n{filler}Match two\n");
    let (body, _, _) = body_of(search(&text, "match", 0, 1000));
    assert_eq!(body.matches("[at ").count(), 2, "{body}");
    assert!(body.contains("\n\n[at "), "{body}");
}

#[test]
fn the_whole_phrase_is_looked_for_before_the_words() {
    let text = format!(
        "the red fox\n{}red and then a fox jumps\n",
        "filler\n".repeat(5)
    );
    let (body, _, _) = body_of(search(&text, "red fox", 0, 1000));
    assert!(body.starts_with("[at 0]\nthe red fox"), "{body}");
    assert!(!body.contains("then a fox"), "{body}");
}

#[test]
fn when_no_line_has_the_phrase_the_lines_with_all_words_match() {
    let text = "fox then red\nnothing here\nred is near the fox\n";
    let (body, _, _) = body_of(search(text, "red fox", 0, 1000));
    assert!(body.contains("fox then red"), "{body}");
    assert!(body.contains("red is near the fox"), "{body}");
    assert_eq!(body.matches("[at ").count(), 1, "{body}");
}

#[test]
fn no_match_is_none_and_the_no_match_text_names_the_length() {
    assert_eq!(search("alpha beta", "gamma", 0, 1000), Search::NoMatch);
    assert_eq!(
        no_match_text("gamma", 0, 4321),
        "No text matches \"gamma\". The page has 4321 characters."
    );
    assert_eq!(
        no_match_text("gamma", 900, 4321),
        "No text from character 900 on matches \"gamma\". The page has 4321 characters."
    );
}

#[test]
fn a_blank_or_diacritic_only_find_matches_nothing() {
    assert_eq!(search("abc", "", 0, 1000), Search::NoMatch);
    assert_eq!(search("abc", "\u{301}", 0, 1000), Search::NoMatch);
}

#[test]
fn search_from_a_position_ignores_the_text_before_it() {
    let text = "match early\nfiller\nmatch late\n";
    let from = text.find("match late").expect("late");
    let (body, _, _) = body_of(search(text, "match", from, 1000));
    assert!(
        body.starts_with(&format!("[at {from}]\nmatch late")),
        "{body}"
    );
    assert!(!body.contains("early"), "{body}");
}

#[test]
fn more_passages_than_fit_are_counted_and_the_cursor_gives_the_next_one() {
    let filler = "filler line of text\n".repeat(8);
    let text: String = (0..5).map(|n| format!("match {n}\n{filler}")).collect();
    let (body, remaining, next) = body_of(search(&text, "match", 0, 120));
    assert!(body.chars().count() <= 120, "{body}");
    assert!(remaining >= 3, "{remaining}: {body}");
    let (later, later_remaining, _) = body_of(search(&text, "match", next, 120));
    assert!(
        later.contains("match 1") || later.contains("match 2"),
        "{later}"
    );
    assert!(later_remaining < remaining);
}

#[test]
fn a_very_long_line_is_cut_round_its_match_within_the_budget() {
    let line = format!("{}needle{}", "a ".repeat(4000), "b ".repeat(4000));
    let budget = 300;
    let (body, remaining, next) = body_of(search(&line, "needle", 0, budget));
    assert!(
        body.chars().count() <= budget,
        "{} chars",
        body.chars().count()
    );
    assert!(body.contains("needle"), "{body}");
    assert!(body.starts_with("[at "), "{body}");
    // The one match is inside the window, so the call from the cut finds nothing more.
    assert_eq!(remaining, 0);
    assert!(next > 0);
    assert_eq!(search(&line, "needle", next, budget), Search::NoMatch);
}

#[test]
fn a_second_match_on_a_cut_line_is_counted_and_found_by_the_next_call() {
    let line = format!("first {}second {}", "a ".repeat(3000), "b ".repeat(3000));
    let (body, remaining, next) = body_of(search(&line, "first", 0, 300));
    assert!(body.contains("first"), "{body}");
    assert_eq!(remaining, 0);
    let (later, later_remaining, _) = body_of(search(&line, "second", next, 300));
    assert!(later.contains("second"), "{later}");
    assert_eq!(later_remaining, 0);
    let (cut, count, _) = body_of(search(&line, "a", 0, 300));
    assert!(cut.chars().count() <= 300);
    assert!(count > 0);
}

#[test]
fn a_long_line_cut_round_a_match_keeps_its_match_inside_the_window() {
    let line = format!("{}needle", "x".repeat(5000));
    let (body, _, _) = body_of(search(&line, "needle", 0, 400));
    assert!(body.chars().count() <= 400);
    assert!(body.ends_with("needle"), "{body}");
}

#[test]
fn the_more_note_says_how_many_remain_and_the_call_to_make() {
    assert_eq!(
        more_note("pret", 3, 4567),
        "\nNote: 3 more matches for \"pret\". Call again with find=\"pret\" and start=4567 to read on."
    );
    assert_eq!(
        more_note("pret", 1, 9),
        "\nNote: 1 more match for \"pret\". Call again with find=\"pret\" and start=9 to read on."
    );
}

#[test]
fn the_more_note_never_uses_the_reading_progress_wording() {
    let note = more_note("x", 2, 10);
    assert!(!note.contains("[truncated: showing characters"), "{note}");
}

#[test]
fn a_passage_is_not_repeated_by_the_next_call() {
    let filler = "filler line of text\n".repeat(8);
    let text: String = (0..4).map(|n| format!("match {n}\n{filler}")).collect();
    let mut from = 0;
    let mut seen = Vec::new();
    for _ in 0..10 {
        match search(&text, "match", from, 150) {
            Search::NoMatch => break,
            Search::Passages {
                body,
                remaining,
                next,
            } => {
                for n in 0..4 {
                    if body.contains(&format!("match {n}\n")) {
                        seen.push(n);
                    }
                }
                if remaining == 0 {
                    break;
                }
                from = next;
            }
        }
    }
    assert_eq!(seen, vec![0, 1, 2, 3]);
}
