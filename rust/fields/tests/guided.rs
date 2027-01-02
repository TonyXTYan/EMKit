//! The same reference values as tests/guided.test.mjs, from oracle/guided/generate.py.
use emkit_fields::guided::{graded, hollow, linear};

const REFERENCE: &str = include_str!("../../../tests/reference/guided.json");

/// The rows of one list of the fixture, each as its text. The fixture is flat enough for this.
fn rows(list: &str) -> Vec<&'static str> {
    let from = REFERENCE
        .find(&format!("\"{list}\": ["))
        .expect("a list of that name");
    let text = &REFERENCE[from..];
    let to = text.find("\n ]").expect("the end of the list");
    text[..to].split("{").skip(1).collect()
}
fn field<'a>(row: &'a str, name: &str) -> &'a str {
    let from = row.find(&format!("\"{name}\": ")).expect(name) + name.len() + 4;
    row[from..]
        .split(['\n', '}'])
        .next()
        .unwrap()
        .trim()
        .trim_end_matches(',')
        .trim_matches('"')
}
fn number(row: &str, name: &str) -> f64 {
    field(row, name).parse().expect(name)
}
fn close(a: f64, b: f64, limit: f64, what: &str) {
    assert!((a / b - 1.).abs() < limit, "{what}: {a} and {b}");
}

#[test]
fn hollow_guides_by_the_bounce_angle() {
    let all = rows("guides");
    assert_eq!(all.len(), 10);
    for row in all {
        let mode = field(row, "mode");
        let digit = |i: usize| mode[i..=i].parse::<u32>().unwrap();
        let it = hollow(
            number(row, "width") / 1e3,
            number(row, "height") / 1e3,
            number(row, "fill"),
            digit(2),
            digit(3),
            number(row, "frequency") * 1e9,
        )
        .unwrap();
        close(it.cutoff / 1e9, number(row, "cutoff"), 1e-14, "cutoff");
        close(it.wavenumber, number(row, "beta"), 2e-13, "beta"); // the angle loses digits near cutoff
        assert_eq!(it.travels.to_string(), field(row, "travels"));
        if it.travels {
            close(it.group, number(row, "group"), 2e-13, "group");
            close(1. / it.group, number(row, "phase"), 2e-13, "phase");
        }
    }
    assert!(hollow(0.02, 0.01, 1., 0, 0, 1e10).is_err());
    assert!(hollow(-0.02, 0.01, 1., 1, 0, 1e10).is_err());
}

#[test]
fn fibre_patterns_by_the_join_at_the_edge() {
    let text = &REFERENCE[REFERENCE.find("\"fibres\": [").expect("the fibres")..];
    let text = &text[..text.find("\"spots\"").expect("their end")];
    let mut v = 0.;
    let mut count = 0;
    for row in text.split('{').skip(1) {
        if row.contains("\"V\"") {
            v = number(row, "V");
            continue;
        }
        let name = field(row, "name");
        let digit = |i: usize| name[i..=i].parse::<u32>().unwrap();
        let (u, b) = linear(digit(2) as i32, digit(3), v).unwrap();
        close(u, number(row, "u"), 2e-13, name);
        close(b, number(row, "b"), 2e-11, name); // less of it is left near the start of a pattern
        count += 1;
    }
    assert_eq!(count, 15);
    assert!(linear(1, 1, 2.4).is_err());
    assert!(linear(1, 1, 2.41).is_ok());
    assert!(linear(0, 0, 2.).is_err());
}

#[test]
fn graded_patterns_by_steps_through_the_wave_equation() {
    let text = &REFERENCE[REFERENCE.find("\"graded\": [").expect("the graded fibres")..];
    let text = &text[..text.find("\"beams\"").expect("their end")];
    let mut v = 0.;
    let mut count = 0;
    for row in text.split('{').skip(1) {
        if row.contains("\"V\"") {
            v = number(row, "V");
            continue;
        }
        if v > 20. {
            continue; // too many turns of the field for steps this long
        }
        let name = field(row, "name");
        let digit = |i: usize| name[i..=i].parse::<u32>().unwrap();
        let (u, b) = graded(digit(2) as i32, digit(3), v).unwrap();
        close(u, number(row, "u"), 1e-8, name);
        close(b, number(row, "b"), 1e-7, name);
        count += 1;
    }
    assert_eq!(count, 6);
    assert!(graded(1, 1, 3.5).is_err());
    assert!(graded(1, 1, 3.53).is_ok());
}
