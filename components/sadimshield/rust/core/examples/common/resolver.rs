/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

//! A domain resolver for the examples, which run without Gecko's public
//! suffix list.

use adblock::url_parser::ResolvesDomain;

pub struct NaiveResolver;
impl ResolvesDomain for NaiveResolver {
    fn get_host_domain(&self, host: &str) -> (usize, usize) {
        // Last two labels; three under a two-letter country code with a short
        // second label (example.com.eg). Good enough for timing, not for use.
        let parts: Vec<&str> = host.split('.').collect();
        let n = if parts.len() >= 3
            && parts[parts.len() - 1].len() == 2
            && parts[parts.len() - 2].len() <= 3
        {
            3
        } else {
            2
        };
        if parts.len() <= n {
            return (0, host.len());
        }
        let keep: usize = parts[parts.len() - n..]
            .iter()
            .map(|p| p.len())
            .sum::<usize>()
            + n
            - 1;
        (host.len() - keep, host.len())
    }
}
