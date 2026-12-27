<?php

namespace App\Classes;

use Symfony\Component\HtmlSanitizer\HtmlSanitizer;
use Symfony\Component\HtmlSanitizer\HtmlSanitizerConfig;

class Sanitizer
{
    protected HtmlSanitizer $htmlSanitizer;

    public function __construct()
    {
        $this->htmlSanitizer = $this->getHtmlSanitizer();
    }

    /** Whether nothing is left without the markup, as in "<p></p>". */
    public static function isBlank(mixed $text): bool
    {
        return blank(preg_replace('/[\s\x{00A0}\x{200B}]+/u', '', html_entity_decode(strip_tags((string) $text, '<img>'))));
    }

    public function get(?string $string): string
    {
        if (self::isBlank($string)) {
            return '';
        }

        $string = $this->sanitizeHtml($string);

        return $string;
    }

    protected function sanitizeHtml(string $string): string
    {
        return $this->htmlSanitizer->sanitize($string);
    }

    protected function getHtmlSanitizer(): HtmlSanitizer
    {
        $config = (new HtmlSanitizerConfig)
            ->allowSafeElements();

        return new HtmlSanitizer($config);
    }
}
