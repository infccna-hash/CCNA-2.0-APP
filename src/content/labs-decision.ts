import type { DecisionLab } from '../game/types'

// Blueprint 5.1 and 5.2 have nothing to cable or misconfigure, so these labs ask for a verdict instead:
// what should the AI agent be allowed to do, and what makes a safe, useful prompt.

export const decisionLabs: DecisionLab[] = [
  {
    id: 'lab-agent-leash',
    kind: 'decision',
    title: 'Agent on a Leash',
    requires: 'a1-agents',
    district: 'aicore',
    briefing: [
      { speaker: 'mara', text: 'The Grid team gave an AI agent access to the network to help with night shifts. It is fast. It is also very sure of itself.' },
      { speaker: 'byte', text: 'An agent plans, calls tools and acts. Your job is to decide what it may do, when, and who checks it.' },
      { speaker: 'null', text: 'GIVE IT THE KEYS. WHAT COULD POSSIBLY GO WRONG.' },
    ],
    symptom: 'Six proposals from the night-shift agent. Approve the safe way to handle each one.',
    scenarios: [
      {
        title: 'The 02:00 cleanup',
        box: 'AGENT PLAN  core-sw1  02:00\n> Will run: configure terminal\n> Will run: no vlan 10\nReason: "cleanup: VLAN 10 looks unused"',
        question: 'What do you let the agent do?',
        options: [
          { text: 'Approve it: the agent already checked, and 02:00 is a quiet time.', why: '"Looks unused" is a guess. VLAN 10 may carry printers, cameras or a trunk-only service. Deleting a VLAN on the core is an outage you find out about at 08:00.' },
          {
            text: 'Read-only first: have it run show vlan id 10 and show interfaces trunk, attach the evidence, and wait for a human to approve the change.',
            ok: true,
            why: 'Read-only by default, evidence before action, and a human approves any change. If VLAN 10 really is dead, the change goes into a normal change window with a rollback plan.',
          },
          { text: 'Let it run, but tell it to re-create VLAN 10 if anything breaks.', why: 'Re-creating the VLAN does not restore its name, port assignments or the traffic that died in the meantime. "Fix it after" is not a rollback plan.' },
          { text: 'Block the agent from the core for good. AI is too risky.', why: 'Throwing the tool away loses the useful part: fast, read-only evidence gathering. The answer is guardrails, not a ban.' },
        ],
      },
      {
        title: 'Which keys?',
        box: 'AGENT REQUEST\nNeed credentials to collect show output from 214 switches.\nSuggested: admin / privilege 15 (shared team account)',
        question: 'What account should the agent use?',
        options: [
          { text: 'The shared privilege 15 admin account. It works everywhere.', why: 'Full rights for a job that only reads. If the agent misbehaves or its credentials leak, the attacker owns all 214 switches, and the logs only say "admin".' },
          { text: 'Your own personal login, so you can see what it does.', why: 'Its actions would look like yours in every log. Accountability is lost, and your password now lives in another system.' },
          {
            text: 'A dedicated agent account with read-only rights (show commands only via TACACS+ command authorization), its own name in the logs.',
            ok: true,
            why: 'Least privilege: it can do exactly the job and nothing more, and every action is traceable to the agent identity.',
          },
          { text: 'No credentials. Let it scrape the switches over SNMP v2c with community "public".', why: 'Swapping one bad secret for a worse one: v2c sends the community in clear text, and "public" is the first string an attacker tries.' },
        ],
      },
      {
        title: 'Flapping neighbors',
        box: 'AGENT ALERT\nOSPF neighbor 10.0.12.2 flapped 6 times in 10 min on R7 Gi0/0.\nProposed fix: clear ip ospf process  (on ALL 40 routers)',
        question: 'What is the right response?',
        options: [
          { text: 'Run it on all 40 routers: a clean restart fixes most OSPF problems.', why: 'Resetting OSPF everywhere drops every adjacency in the network at once to fix one link. The blast radius is the whole Grid.' },
          { text: 'Run it on R7 only, right now, without telling anyone.', why: 'Smaller, but still a blind change during an incident, with no evidence of the cause and no approval.' },
          {
            text: 'Have it gather evidence on R7 and its neighbor (show interfaces for errors, show logging, show ip ospf neighbor), propose a fix for that one link, and wait for approval.',
            ok: true,
            why: 'Scope the action to where the problem is, find the cause first (flaps often come from CRC errors or a dying link), and keep a human in the loop.',
          },
          { text: 'Ignore it. Flaps fix themselves.', why: 'Six flaps in ten minutes is a symptom: a bad cable, duplex, MTU or CPU problem. Ignoring it waits for the outage.' },
        ],
      },
      {
        title: 'Paper trail',
        box: 'AGENT CONFIG\nlogging: errors only\nreason: "reduce noise and disk usage"',
        question: 'How should the agent\u2019s own actions be logged?',
        options: [
          { text: 'Only errors. Successful actions do not need a record.', why: 'The dangerous actions are usually the ones that "succeeded". Without them, nobody can audit or replay what happened.' },
          {
            text: 'Every tool call, command and output, tagged with the agent identity, sent to the central syslog/SIEM it cannot delete.',
            ok: true,
            why: 'Full, tamper-resistant logging makes every action auditable and helps you trace a bad outcome back to a bad decision.',
          },
          { text: 'Let the agent keep its own log file and clean it up weekly.', why: 'A system that can edit its own records cannot be audited. Logs belong somewhere it has no write access.' },
          { text: 'No logging: the agent explains its reasoning in chat anyway.', why: 'A chat explanation is not evidence. It can be wrong, incomplete or gone tomorrow.' },
        ],
      },
      {
        title: 'Confident and wrong',
        box: 'AGENT REPORT\n"Gi0/1 on SW4 has 12,000 CRC errors. Replace the cable now."\n(you have not seen any show output yet)',
        question: 'What do you do with this finding?',
        options: [
          { text: 'Send a technician: the agent is usually right.', why: '"Usually" is not good enough. Generative models can state made-up details with total confidence.' },
          {
            text: 'Check the ground truth first: look at show interfaces gi0/1 on SW4 yourself (or have the agent attach the raw output), then decide.',
            ok: true,
            why: 'Verify AI output against the real device data before acting. If the counters are there, great; if not, you just avoided a wasted truck roll.',
          },
          { text: 'Ask the agent "are you sure?" and go with its second answer.', why: 'Asking the same model again is not verification. It may simply repeat itself or change its mind for no reason.' },
          { text: 'Ignore it: AI output is never reliable.', why: 'The finding may be real. The right move is a quick check, not blind trust or blind dismissal.' },
        ],
      },
      {
        title: 'Right job for the agent',
        box: 'PLANNING\nWhich task should the Grid give the agent first?',
        question: 'Pick the task that fits agentic AI best today.',
        options: [
          { text: 'Push firewall rule changes to production on its own, 24/7.', why: 'Unsupervised write access to a security device is the highest-risk use you could pick.' },
          { text: 'Replace the change-management process: the agent decides what goes live.', why: 'Change management exists so humans review risk and timing. An agent can draft a change, not own the approval.' },
          {
            text: 'Triage alerts: collect show output from the devices involved, correlate it, and write a summary with a suggested fix for the on-call engineer.',
            ok: true,
            why: 'Read-only, high-volume, time-saving work with a human making the final call. This is where agents shine now.',
          },
          { text: 'Store every device password in its prompt so it never gets stuck.', why: 'Secrets in a prompt can be logged, leaked or echoed back. Use a vault and scoped credentials.' },
        ],
      },
    ],
    debrief:
      'Guardrails for agentic AI in a network: least-privilege credentials of its own, read-only by default, a human approves every change, actions scoped to the problem, everything logged somewhere it cannot edit, and its findings checked against real device data.',
  },
  {
    id: 'lab-prompt-forge',
    kind: 'decision',
    title: 'Prompt Forge',
    requires: 'a2-prompts',
    district: 'aicore',
    briefing: [
      { speaker: 'mara', text: 'Everyone on the team now talks to an AI assistant. Some get great answers. Some leak passwords. Most get mush.' },
      { speaker: 'byte', text: 'A good prompt has a persona, a clear task, the right context, an output format, and nothing it should not contain.' },
    ],
    symptom: 'Six situations. Pick the prompt (or the move) that gets a useful, safe answer.',
    scenarios: [
      {
        title: 'Who is answering?',
        box: 'GOAL\nYou want a review of a branch router config for security problems.',
        question: 'Which prompt is best?',
        options: [
          { text: '"Check this."', why: 'No role, no task, no criteria. You get a generic summary, not a security review.' },
          {
            text: '"You are a senior Cisco network security engineer. Review this IOS XE branch config for security weaknesses and list each issue with the fix command."',
            ok: true,
            why: 'Persona (senior security engineer), a precise task (security review), the platform (IOS XE) and what to return (issue + fix command).',
          },
          { text: '"Is this config good or bad? Yes or no."', why: 'A yes/no answer throws away all the detail you actually need to fix anything.' },
          { text: '"Write me a whole new config from scratch."', why: 'You asked for a review, not a rewrite. A fresh config ignores what the site actually needs.' },
        ],
      },
      {
        title: 'Shape of the answer',
        box: 'GOAL\nYou pasted (sanitized) show interfaces output from 12 ports\nand want to know which ones have errors.',
        question: 'Which instruction gets the most useful output?',
        options: [
          { text: '"Tell me about these interfaces."', why: 'You will get paragraphs about every port, including the healthy ones.' },
          { text: '"Be detailed."', why: 'Detail is not structure. Long prose is harder to act on.' },
          {
            text: '"Answer only as a table with columns Interface, Error counters, Likely cause, Next command to run. Skip ports with zero errors."',
            ok: true,
            why: 'An explicit output format (a table with named columns) and a filter: you can act on it in seconds or paste it into a ticket.',
          },
          { text: '"Answer in JSON." with no fields named.', why: 'Right idea, but without field names every answer comes back in a different shape. Name the keys.' },
        ],
      },
      {
        title: 'Secrets in the paste',
        box: 'SITUATION\nYou want help with a full running-config. It contains:\n  enable secret 9 $9$...\n  snmp-server community GRIDWATCH RO\n  crypto isakmp key Sup3rSecret address 203.0.113.9\n  customer IP plans',
        question: 'Your company only approved an internal AI tool for internal data. What do you do?',
        options: [
          { text: 'Paste it into a public chatbot. The enable secret is hashed anyway.', why: 'The SNMP community and the VPN pre-shared key are in clear text, and customer IP plans are confidential. Public tools may store and train on it.' },
          { text: 'Paste it into the public chatbot and add "please forget this afterwards".', why: 'You cannot un-send data. The instruction does nothing for data retention.' },
          {
            text: 'Use the approved internal tool, and still mask secrets first (communities, keys, passwords, customer addresses), since the AI does not need them to help.',
            ok: true,
            why: 'Respect the data classification: confidential and restricted data only goes to approved tools, and secrets get removed anyway. Least data, like least privilege.',
          },
          { text: 'Split it into small chunks so no single message has everything.', why: 'Every chunk still leaves the building. Splitting hides nothing.' },
        ],
      },
      {
        title: 'Set the limits',
        box: 'GOAL\nAdd a rule to ACL WEB-IN so staff can reach 10.2.2.10 on 443,\nwithout breaking anything that works today.',
        question: 'Which prompt sets the right instructions?',
        options: [
          { text: '"Fix my ACL."', why: 'The AI has to guess the goal and may happily rewrite the whole list.' },
          {
            text: '"Give me one line to add to the named extended ACL WEB-IN, with a sequence number that places it before the final deny. Do not remove or reorder existing lines. Explain the line in one sentence."',
            ok: true,
            why: 'Clear task, hard constraints (named extended ACL, keep existing lines, placement) and a short required explanation, so you can check it.',
          },
          { text: '"Make the ACL as secure as possible."', why: 'Maximum security is "deny everything". That is not what you need.' },
          { text: '"Write a new ACL and I will replace the old one."', why: 'Replacing a production ACL is risky and was not the task. Constraints keep the change small.' },
        ],
      },
      {
        title: 'Classify before you paste',
        box: 'WHICH OF THESE\nmay go into a PUBLIC AI tool?',
        question: 'Pick the one that is safe for a public tool.',
        options: [
          { text: 'The internal IP addressing plan for all Grid sites.', why: 'Internal data: it maps your network for an attacker.' },
          { text: 'The customer contact list for a ticket summary.', why: 'Confidential, personal data. It needs an approved tool and often must not leave at all.' },
          { text: 'The VPN pre-shared key, to check it is strong enough.', why: 'Restricted: a secret is never pasted anywhere. Check strength with a local tool or policy.' },
          {
            text: 'A general question: "Explain OSPF hello and dead timers and why they must match."',
            ok: true,
            why: 'Public knowledge with nothing about your network. Classification levels: public, internal, confidential, restricted.',
          },
        ],
      },
      {
        title: 'The full forge',
        box: 'GOAL\nA weekly report from 3 devices\u2019 (sanitized) logs\nfor your manager.',
        question: 'Which prompt combines everything?',
        options: [
          { text: '"Summarize these logs."', why: 'No audience, no format, no focus. You will get a wall of text.' },
          { text: '"You are an expert. Do your best."', why: 'A persona with no task, context or format is still a vague prompt.' },
          {
            text: '"You are a network operations lead writing for a non-technical manager. From these sanitized syslog lines, list the 3 most important events of the week, each with impact and action taken. Use 3 bullets, under 120 words. Do not invent events that are not in the logs."',
            ok: true,
            why: 'Persona, audience, task, context (sanitized logs), output format and length, plus a constraint against made-up content.',
          },
          { text: '"Write a report. Include passwords so the manager can log in."', why: 'Never put credentials into a prompt or a report.' },
        ],
      },
    ],
    debrief:
      'A strong prompt: a persona, a precise task, the context it needs, an explicit output format, and constraints (what not to change, length, "do not invent"). Before pasting anything, classify it: public is fine, internal and confidential need an approved tool, restricted secrets never go in.',
  },
]
