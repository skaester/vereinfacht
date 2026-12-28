<?php

return [
    'label' => 'Rolle|Rollen',
    'name_help' => 'Zum Beispiel Schriftführung. Die Zeichen | . , sind nicht erlaubt.',
    'name_taken' => 'Eine Rolle mit diesem Namen gibt es schon.',
    'users_count' => 'Benutzer',
    'areas' => [
        'members' => 'Mitglieder',
        'memberships' => 'Mitgliedschaften',
        'supervisors' => 'Aufsichten',
        'weapons' => 'Waffenbesitzkarten und Waffenbehörde',
        'finances' => 'Finanzen',
        'tools' => 'Werkzeuge',
        'settings' => 'Vereinseinstellungen',
        'changeLog' => 'Änderungsprotokoll',
        'users' => 'Benutzer verwalten',
    ],
    'areas_help' => [
        'members' => 'Namen, Anschrift, E-Mail und Geburtstag. Bearbeiten schließt das Ansehen der Mitgliedschaften ein.',
        'memberships' => 'Beiträge und Bankverbindung (IBAN), dazu die Mitglieder und ihre eingescannten Dokumente.',
        'supervisors' => 'Nur die Seite „Aufsichten“: Name, Mitgliedsnummer, Daten der Bescheinigung und das Dokument. Keine Anschrift, keine Beiträge, keine Bankdaten. Wer Mitglieder ansehen oder bearbeiten darf, darf das hier auch.',
        'weapons' => 'Wer eine Waffenbesitzkarte hat, und die Meldung an die Waffenbehörde nach einem Austritt. Zeigt dafür auch Anschrift und Geburtsdatum. Nur vergeben, wenn es nötig ist.',
        'finances' => 'Umsätze, Buchungen, Geschäftspartner und Konten des Vereins.',
        'tools' => 'Alles unter „Kommunikation“, dazu Sammel- und Einzellastschrift, Offene Beiträge, Spenden und Import / Export Excel. Erlaubt auch das Einziehen von Beiträgen und zeigt Bankdaten.',
        'settings' => 'Vereinsdaten, Sparten, Mitgliedschaftsarten und Steuerkonten.',
        'changeLog' => 'Wer wann was geändert hat. Zeigt auch frühere Anschriften und Beiträge, von IBANs nur das Ende.',
        'users' => 'Vorsicht: Wer Benutzer verwaltet, kann jede Rolle vergeben, auch Admin.',
    ],
    'levels' => [
        'none' => 'Kein Zugriff',
        'view' => 'Ansehen',
        'edit' => 'Bearbeiten',
        'allowed' => 'Erlaubt',
    ],
    'in_use' => 'Diese Rolle wird noch verwendet',
    'in_use_help' => 'Sie ist :count Benutzer zugewiesen. Gib zuerst unter „Benutzer“ eine andere Rolle.|Sie ist :count Benutzern zugewiesen. Gib ihnen zuerst unter „Benutzer“ eine andere Rolle.',
];
