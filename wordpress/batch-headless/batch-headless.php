<?php
/**
 * Plugin Name: BATCH Headless CMS
 * Description: Адмінка для сайту batchcoffeeroastery.com — товари, банери, категорії, рецепти, журнал, команда, промокоди, налаштування. Віддає дані сайту через REST API (/wp-json/batch/v1/...).
 * Version: 1.1.0
 * Author: BATCH
 * Requires PHP: 7.4
 *
 * Needs the "Secure Custom Fields" plugin (by WordPress.org) for the field UI.
 *
 * The REST payloads deliberately mirror the shapes the Next.js site used to
 * get from Sanity's GROQ queries, so the site's adapters stay unchanged.
 */

if (!defined('ABSPATH')) {
    exit;
}

/* -------------------------------------------------------------------------
 * Post types
 * ---------------------------------------------------------------------- */

const BATCH_TYPES = [
    // cpt slug          => [cache tag,   menu title,                 icon]
    'batch_product'    => ['product',     'Товари',                   'dashicons-coffee'],
    'batch_banner'     => ['banner',      'Банери на головній',       'dashicons-images-alt2'],
    'batch_category'   => ['category',    'Категорії на головній',    'dashicons-screenoptions'],
    'batch_brew_guide' => ['brewGuide',   'Рецепти (Brew Guide)',     'dashicons-clipboard'],
    'batch_team'       => ['teamMember',  'Команда (Про нас)',        'dashicons-groups'],
    'batch_promo'      => ['promoCode',   'Промокоди',                'dashicons-tickets-alt'],
];

add_action('init', function () {
    $position = 5;
    foreach (BATCH_TYPES as $cpt => [$tag, $title, $icon]) {
        $supports = ['title', 'page-attributes'];
        // Single-image types use the native "Featured image" box.
        if (in_array($cpt, ['batch_banner', 'batch_category', 'batch_brew_guide', 'batch_team'], true)) {
            $supports[] = 'thumbnail';
        }
        register_post_type($cpt, [
            'label'         => $title,
            'labels'        => [
                'name'          => $title,
                'singular_name' => $title,
                'add_new'       => 'Додати',
                'add_new_item'  => 'Додати',
                'edit_item'     => 'Редагувати',
            ],
            'public'        => false,
            'show_ui'       => true,
            'show_in_menu'  => true,
            'show_in_rest'  => false,
            'menu_position' => $position++,
            'menu_icon'     => $icon,
            'supports'      => $supports,
            'hierarchical'  => false,
        ]);
    }
});

/* -------------------------------------------------------------------------
 * Options page (site settings) + field groups
 * ---------------------------------------------------------------------- */

add_action('acf/init', function () {
    if (function_exists('acf_add_options_page')) {
        acf_add_options_page([
            'page_title' => 'Налаштування сайту',
            'menu_title' => 'Налаштування сайту',
            'menu_slug'  => 'batch-settings',
            'capability' => 'manage_options',
            'icon_url'   => 'dashicons-admin-generic',
            'position'   => 3,
            'redirect'   => false,
        ]);
    }

    if (!function_exists('acf_add_local_field_group')) {
        return;
    }

    $loc = fn($cpt) => [[['param' => 'post_type', 'operator' => '==', 'value' => $cpt]]];
    $text = fn($name, $label, $extra = []) => array_merge(
        ['key' => "field_batch_{$name}", 'name' => $name, 'label' => $label, 'type' => 'text'],
        $extra
    );

    /* ---- Product ---- */
    acf_add_local_field_group([
        'key'      => 'group_batch_product',
        'title'    => 'Товар',
        'location' => $loc('batch_product'),
        'fields'   => [
            ['key' => 'field_batch_p_tab_main', 'label' => 'Основне', 'type' => 'tab'],
            ['key' => 'field_batch_p_category', 'name' => 'category', 'label' => 'Категорія', 'type' => 'select', 'required' => 1,
                'choices' => ['beans' => 'Кава в зернах', 'drip' => 'Дріп-пакети', 'capsules' => 'Капсули', 'gear' => 'Аксесуари', 'grinders' => 'Млинки', 'gifts' => 'Подарункові сети']],
            ['key' => 'field_batch_p_short', 'name' => 'shortDescription', 'label' => 'Короткий опис', 'type' => 'text', 'required' => 1, 'maxlength' => 120],
            ['key' => 'field_batch_p_story', 'name' => 'story', 'label' => 'Опис на сторінці товару', 'type' => 'textarea', 'rows' => 6],
            ['key' => 'field_batch_p_badge', 'name' => 'badge', 'label' => 'Бейдж', 'type' => 'text', 'instructions' => 'Новий, Bestseller, Funky… Порожньо — без бейджа.'],
            ['key' => 'field_batch_p_instock', 'name' => 'inStock', 'label' => 'В наявності', 'type' => 'true_false', 'ui' => 1, 'default_value' => 1],

            ['key' => 'field_batch_p_tab_variants', 'label' => 'Ціни', 'type' => 'tab'],
            ['key' => 'field_batch_p_weights', 'name' => 'weights', 'label' => 'Варіанти ваги і ціни', 'type' => 'repeater', 'required' => 1, 'min' => 1, 'layout' => 'table', 'button_label' => 'Додати варіант',
                'sub_fields' => [
                    ['key' => 'field_batch_p_w_label', 'name' => 'label', 'label' => 'Лейбл (напр. 250 г)', 'type' => 'text', 'required' => 1],
                    ['key' => 'field_batch_p_w_grams', 'name' => 'grams', 'label' => 'Грамів', 'type' => 'number', 'required' => 1, 'min' => 1],
                    ['key' => 'field_batch_p_w_price', 'name' => 'price', 'label' => 'Ціна, ₴', 'type' => 'number', 'required' => 1, 'min' => 0],
                    ['key' => 'field_batch_p_w_wholesale', 'name' => 'wholesalePrice', 'label' => 'Гуртова ціна, ₴', 'type' => 'number', 'min' => 0],
                ]],

            ['key' => 'field_batch_p_tab_origin', 'label' => 'Походження', 'type' => 'tab'],
            $text('origin', 'Походження (короткий текст)'),
            $text('country', 'Країна'),
            $text('region', 'Регіон'),
            $text('process', 'Обробка'),
            $text('altitude', 'Висота'),
            $text('varietal', 'Сорт'),
            $text('farm', 'Ферма'),
            $text('harvest', 'Збір'),

            ['key' => 'field_batch_p_tab_taste', 'label' => 'Смак', 'type' => 'tab'],
            ['key' => 'field_batch_p_notes', 'name' => 'notes', 'label' => 'Смакові ноти', 'type' => 'textarea', 'rows' => 4, 'new_lines' => '', 'instructions' => 'Кожна нота з нового рядка (до 5).'],
            ['key' => 'field_batch_p_acidity', 'name' => 'acidity', 'label' => 'Кислотність (1-5)', 'type' => 'number', 'min' => 1, 'max' => 5],
            ['key' => 'field_batch_p_sweetness', 'name' => 'sweetness', 'label' => 'Солодкість (1-5)', 'type' => 'number', 'min' => 1, 'max' => 5],
            ['key' => 'field_batch_p_bitterness', 'name' => 'bitterness', 'label' => 'Гіркота (1-5)', 'type' => 'number', 'min' => 1, 'max' => 5],
            ['key' => 'field_batch_p_roasts', 'name' => 'roasts', 'label' => 'Профілі обсмажки', 'type' => 'checkbox', 'allow_custom' => 1, 'save_custom' => 1,
                'choices' => ['Еспресо' => 'Еспресо', 'Фільтр' => 'Фільтр', 'Омні' => 'Омні']],
            ['key' => 'field_batch_p_grinds', 'name' => 'grinds', 'label' => 'Опції помелу', 'type' => 'checkbox', 'allow_custom' => 1, 'save_custom' => 1,
                'choices' => array_combine($g = ['Не молоти', 'Джезва', 'Чашка (дрібно)', 'Еспресо', 'Мока (Гейзерна кавоварка)', 'Аеропрес', 'V-60', 'Батч Брю', 'Клевер', 'Френч-прес'], $g)],

            ['key' => 'field_batch_p_tab_brewing', 'label' => 'Рецепти', 'type' => 'tab'],
            ['key' => 'field_batch_p_brewing', 'name' => 'brewing', 'label' => 'Способи приготування', 'type' => 'repeater', 'layout' => 'block', 'button_label' => 'Додати спосіб',
                'sub_fields' => [
                    ['key' => 'field_batch_p_b_method', 'name' => 'method', 'label' => 'Метод', 'type' => 'text', 'required' => 1],
                    ['key' => 'field_batch_p_b_ratio', 'name' => 'ratio', 'label' => 'Пропорція', 'type' => 'text'],
                    ['key' => 'field_batch_p_b_grind', 'name' => 'grind', 'label' => 'Помел', 'type' => 'text'],
                    ['key' => 'field_batch_p_b_temp', 'name' => 'waterTemp', 'label' => 'Температура, °C', 'type' => 'number'],
                    ['key' => 'field_batch_p_b_time', 'name' => 'time', 'label' => 'Час', 'type' => 'text'],
                    ['key' => 'field_batch_p_b_tip', 'name' => 'tip', 'label' => 'Порада', 'type' => 'textarea', 'rows' => 2],
                ]],

            ['key' => 'field_batch_p_tab_media', 'label' => 'Фото', 'type' => 'tab'],
            ['key' => 'field_batch_p_gallery', 'name' => 'gallery', 'label' => 'Галерея', 'type' => 'repeater', 'layout' => 'table', 'button_label' => 'Додати фото',
                'sub_fields' => [
                    ['key' => 'field_batch_p_g_image', 'name' => 'image', 'label' => 'Фото', 'type' => 'image', 'return_format' => 'array', 'preview_size' => 'thumbnail'],
                ]],
            $text('fallbackGradient', 'Резервний градієнт (якщо немає фото)'),
        ],
    ]);

    /* ---- Banner ---- */
    acf_add_local_field_group([
        'key'      => 'group_batch_banner',
        'title'    => 'Банер',
        'location' => $loc('batch_banner'),
        'fields'   => [
            $text('kicker', 'Підпис зверху'),
            $text('titleLine1', 'Заголовок (рядок 1)', ['required' => 1]),
            $text('titleLine2', 'Заголовок (рядок 2)'),
            ['key' => 'field_batch_b_copy', 'name' => 'copy', 'label' => 'Опис', 'type' => 'textarea', 'rows' => 3],
            $text('ctaLabel', 'Текст основної кнопки'),
            $text('ctaHref', 'Куди веде основна кнопка'),
            $text('secondaryLabel', 'Додаткове посилання (текст)'),
            $text('secondaryHref', 'Додаткове посилання (URL)'),
            $text('bannerBadge', 'Бейдж зверху-зліва'),
            $text('markTint', 'Колір splash mark (напр. #8A4A26)'),
            $text('fallbackBg', 'Резервний колір тла (напр. #F5EAD9)'),
        ],
    ]);

    /* ---- Category ---- */
    acf_add_local_field_group([
        'key'      => 'group_batch_category',
        'title'    => 'Категорія',
        'location' => $loc('batch_category'),
        'fields'   => [
            $text('href', 'Куди веде (напр. /shop?category=beans)', ['required' => 1]),
            $text('gradient', 'Градієнт тла (CSS)'),
        ],
    ]);

    /* ---- Brew guide ---- */
    acf_add_local_field_group([
        'key'      => 'group_batch_brew_guide',
        'title'    => 'Рецепт',
        'location' => $loc('batch_brew_guide'),
        'fields'   => [
            $text('tagline', 'Підпис під назвою'),
            ['key' => 'field_batch_g_intro', 'name' => 'intro', 'label' => 'Вступ', 'type' => 'textarea', 'rows' => 4],
            $text('ratio', 'Пропорція'),
            $text('grind', 'Помел'),
            $text('waterTemp', 'Температура'),
            $text('totalTime', 'Загальний час'),
            $text('guideGradient', 'Градієнт-плейсхолдер (CSS)'),
            ['key' => 'field_batch_g_steps', 'name' => 'steps', 'label' => 'Кроки рецепта', 'type' => 'repeater', 'layout' => 'block', 'button_label' => 'Додати крок',
                'sub_fields' => [
                    ['key' => 'field_batch_g_s_time', 'name' => 'time', 'label' => 'Час', 'type' => 'text'],
                    ['key' => 'field_batch_g_s_title', 'name' => 'title', 'label' => 'Назва кроку', 'type' => 'text', 'required' => 1],
                    ['key' => 'field_batch_g_s_body', 'name' => 'body', 'label' => 'Опис', 'type' => 'textarea', 'rows' => 3],
                ]],
            ['key' => 'field_batch_g_tips', 'name' => 'tips', 'label' => 'Поради', 'type' => 'repeater', 'layout' => 'table', 'button_label' => 'Додати пораду',
                'sub_fields' => [
                    ['key' => 'field_batch_g_t_text', 'name' => 'text', 'label' => 'Порада', 'type' => 'textarea', 'rows' => 2],
                ]],
        ],
    ]);

    /* ---- Team member ---- */
    acf_add_local_field_group([
        'key'      => 'group_batch_team',
        'title'    => 'Людина',
        'location' => $loc('batch_team'),
        'fields'   => [
            $text('role', 'Посада'),
        ],
    ]);

    /* ---- Promo code ---- */
    acf_add_local_field_group([
        'key'      => 'group_batch_promo',
        'title'    => 'Промокод (код — у заголовку)',
        'location' => $loc('batch_promo'),
        'fields'   => [
            ['key' => 'field_batch_pr_type', 'name' => 'discountType', 'label' => 'Тип знижки', 'type' => 'select', 'required' => 1,
                'choices' => ['percent' => 'Відсоток (%)', 'fixed' => 'Фіксована сума (₴)']],
            ['key' => 'field_batch_pr_value', 'name' => 'discountValue', 'label' => 'Розмір знижки', 'type' => 'number', 'required' => 1, 'min' => 0],
            ['key' => 'field_batch_pr_active', 'name' => 'active', 'label' => 'Активний', 'type' => 'true_false', 'ui' => 1, 'default_value' => 1],
            ['key' => 'field_batch_pr_starts', 'name' => 'startsAt', 'label' => 'Діє з (опційно)', 'type' => 'date_time_picker', 'return_format' => 'Y-m-d H:i:s'],
            ['key' => 'field_batch_pr_expires', 'name' => 'expiresAt', 'label' => 'Діє до (опційно)', 'type' => 'date_time_picker', 'return_format' => 'Y-m-d H:i:s'],
            ['key' => 'field_batch_pr_min', 'name' => 'minSubtotal', 'label' => 'Мін. сума товарів (опційно)', 'type' => 'number', 'min' => 0],
            $text('note', 'Нотатка для себе (опційно)'),
        ],
    ]);

    /* ---- Journal (built-in posts) ---- */
    acf_add_local_field_group([
        'key'      => 'group_batch_journal',
        'title'    => 'Журнал',
        'location' => [[['param' => 'post_type', 'operator' => '==', 'value' => 'post']]],
        'position' => 'side',
        'fields'   => [
            $text('journalCategory', 'Категорія'),
            $text('readTime', 'Час читання (напр. 5 хв)'),
            $text('author', 'Автор'),
            $text('coverGradient', 'Резервний градієнт обкладинки'),
            ['key' => 'field_batch_j_related', 'name' => 'related', 'label' => 'Повʼязані статті', 'type' => 'relationship', 'post_type' => ['post'], 'return_format' => 'id', 'filters' => ['search']],
        ],
    ]);

    /* ---- Site settings (options page) ---- */
    acf_add_local_field_group([
        'key'      => 'group_batch_settings',
        'title'    => 'Налаштування сайту',
        'location' => [[['param' => 'options_page', 'operator' => '==', 'value' => 'batch-settings']]],
        'fields'   => [
            $text('siteTitle', 'Назва сайту'),
            ['key' => 'field_batch_s_desc', 'name' => 'siteDescription', 'label' => 'Опис сайту (SEO)', 'type' => 'textarea', 'rows' => 3],
            $text('contactPhone', 'Телефон'),
            $text('contactEmail', 'Email'),
            $text('address', 'Адреса'),
            $text('hours', 'Графік роботи'),
            $text('instagram', 'Instagram URL'),
            $text('telegram', 'Telegram URL'),
            $text('facebook', 'Facebook URL'),
            $text('promoBarText', 'Текст промо-смужки зверху'),
            ['key' => 'field_batch_s_logo_black', 'name' => 'logoBlack', 'label' => 'Логотип темний', 'type' => 'image', 'return_format' => 'array'],
            ['key' => 'field_batch_s_logo_white', 'name' => 'logoWhite', 'label' => 'Логотип білий', 'type' => 'image', 'return_format' => 'array'],
            ['key' => 'field_batch_s_favicon', 'name' => 'favicon', 'label' => 'Favicon', 'type' => 'image', 'return_format' => 'array'],
            ['key' => 'field_batch_s_og', 'name' => 'ogImage', 'label' => 'OG-зображення', 'type' => 'image', 'return_format' => 'array'],
            ['key' => 'field_batch_s_visit', 'name' => 'visitPhoto', 'label' => "Фото кав'ярні", 'type' => 'image', 'return_format' => 'array'],
            ['key' => 'field_batch_s_tab_tech', 'label' => 'Технічне', 'type' => 'tab'],
            $text('revalidateUrl', 'URL оновлення сайту', ['instructions' => 'https://batchcoffeeroastery.com/api/revalidate']),
            $text('revalidateSecret', 'Секрет оновлення сайту', ['instructions' => 'Той самий, що REVALIDATE_SECRET на хостингу сайту.']),
        ],
    ]);
});

/* -------------------------------------------------------------------------
 * Helpers
 * ---------------------------------------------------------------------- */

function batch_f($name, $post_id)
{
    return function_exists('get_field') ? get_field($name, $post_id) : get_post_meta($post_id, $name, true);
}

function batch_str($v)
{
    if ($v === null || $v === false) return null;
    $v = trim((string) $v);
    return $v === '' ? null : $v;
}

function batch_num($v)
{
    if ($v === null || $v === '' || $v === false) return null;
    return is_numeric($v) ? $v + 0 : null;
}

function batch_lines($v)
{
    if (is_array($v)) $list = $v;
    else $list = preg_split('/\r\n|\r|\n/', (string) $v);
    $list = array_values(array_filter(array_map('trim', $list), fn($s) => $s !== ''));
    return $list ?: null;
}

function batch_img_from_attachment($id)
{
    if (!$id) return null;
    $url = wp_get_attachment_url($id);
    if (!$url) return null;
    $alt = get_post_meta($id, '_wp_attachment_image_alt', true);
    return ['url' => $url, 'alt' => $alt ?: null];
}

function batch_img_from_field($v)
{
    if (is_array($v) && !empty($v['url'])) return ['url' => $v['url'], 'alt' => ($v['alt'] ?? '') ?: null];
    if (is_numeric($v)) return batch_img_from_attachment((int) $v);
    return null;
}

function batch_thumb($post_id)
{
    return batch_img_from_attachment(get_post_thumbnail_id($post_id));
}

function batch_iso($v)
{
    $v = batch_str($v);
    if (!$v) return null;
    try {
        return (new DateTime($v, wp_timezone()))->format(DATE_ATOM);
    } catch (Exception $e) {
        return $v; // let the site's validation reject a malformed date
    }
}

function batch_posts($cpt, $extra = [])
{
    return get_posts(array_merge([
        'post_type'        => $cpt,
        'post_status'      => 'publish',
        'posts_per_page'   => -1,
        'orderby'          => ['menu_order' => 'ASC', 'title' => 'ASC'],
        'suppress_filters' => false,
    ], $extra));
}

/* -------------------------------------------------------------------------
 * Serializers — shapes mirror the former Sanity GROQ projections
 * ---------------------------------------------------------------------- */

function batch_product($p)
{
    $id = $p->ID;
    $weights = [];
    foreach ((array) batch_f('weights', $id) as $w) {
        if (!is_array($w)) continue;
        $weights[] = [
            'label'          => (string) ($w['label'] ?? ''),
            'grams'          => batch_num($w['grams'] ?? null) ?? 0,
            'price'          => batch_num($w['price'] ?? null) ?? 0,
            'wholesalePrice' => batch_num($w['wholesalePrice'] ?? null),
        ];
    }
    $brewing = [];
    foreach ((array) batch_f('brewing', $id) as $b) {
        if (!is_array($b) || empty($b['method'])) continue;
        $brewing[] = [
            'method'    => $b['method'],
            'ratio'     => batch_str($b['ratio'] ?? null),
            'grind'     => batch_str($b['grind'] ?? null),
            'waterTemp' => batch_num($b['waterTemp'] ?? null),
            'time'      => batch_str($b['time'] ?? null),
            'tip'       => batch_str($b['tip'] ?? null),
        ];
    }
    $gallery = [];
    foreach ((array) batch_f('gallery', $id) as $g) {
        $img = is_array($g) ? batch_img_from_field($g['image'] ?? null) : null;
        if ($img) $gallery[] = $img;
    }
    $a = batch_num(batch_f('acidity', $id));
    $s = batch_num(batch_f('sweetness', $id));
    $bt = batch_num(batch_f('bitterness', $id));
    $in = batch_f('inStock', $id);

    return [
        '_id'              => (string) $id,
        'name'             => get_the_title($p),
        'slug'             => $p->post_name,
        'category'         => batch_str(batch_f('category', $id)) ?? 'beans',
        'shortDescription' => (string) (batch_f('shortDescription', $id) ?: ''),
        'story'            => batch_str(batch_f('story', $id)),
        'badge'            => batch_str(batch_f('badge', $id)),
        'inStock'          => ($in === null || $in === '') ? true : (bool) $in,
        'origin'           => batch_str(batch_f('origin', $id)),
        'country'          => batch_str(batch_f('country', $id)),
        'region'           => batch_str(batch_f('region', $id)),
        'process'          => batch_str(batch_f('process', $id)),
        'altitude'         => batch_str(batch_f('altitude', $id)),
        'varietal'         => batch_str(batch_f('varietal', $id)),
        'farm'             => batch_str(batch_f('farm', $id)),
        'harvest'          => batch_str(batch_f('harvest', $id)),
        'notes'            => batch_lines(batch_f('notes', $id)),
        'meters'           => ($a !== null && $s !== null && $bt !== null)
            ? ['acidity' => $a, 'sweetness' => $s, 'bitterness' => $bt] : null,
        'roasts'           => batch_lines(batch_f('roasts', $id)),
        'grinds'           => batch_lines(batch_f('grinds', $id)),
        'weights'          => $weights,
        'brewing'          => $brewing ?: null,
        'gallery'          => $gallery ?: null,
        'fallbackGradient' => batch_str(batch_f('fallbackGradient', $id)),
    ];
}

function batch_banner($p)
{
    $id = $p->ID;
    return [
        '_id'            => (string) $id,
        'slug'           => $p->post_name,
        'kicker'         => batch_str(batch_f('kicker', $id)),
        'titleLine1'     => (string) (batch_f('titleLine1', $id) ?: get_the_title($p)),
        'titleLine2'     => batch_str(batch_f('titleLine2', $id)),
        'copy'           => batch_str(batch_f('copy', $id)),
        'ctaLabel'       => batch_str(batch_f('ctaLabel', $id)),
        'ctaHref'        => batch_str(batch_f('ctaHref', $id)),
        'secondaryLabel' => batch_str(batch_f('secondaryLabel', $id)),
        'secondaryHref'  => batch_str(batch_f('secondaryHref', $id)),
        'badge'          => batch_str(batch_f('bannerBadge', $id)),
        'markTint'       => batch_str(batch_f('markTint', $id)),
        'fallbackBg'     => batch_str(batch_f('fallbackBg', $id)),
        'image'          => batch_thumb($id),
    ];
}

function batch_category($p)
{
    $id = $p->ID;
    $img = batch_thumb($id);
    return [
        '_id'      => (string) $id,
        'title'    => get_the_title($p),
        'href'     => (string) (batch_f('href', $id) ?: '/shop'),
        'gradient' => batch_str(batch_f('gradient', $id)),
        'image'    => $img ? ['url' => $img['url']] : null,
    ];
}

function batch_brew_guide($p)
{
    $id = $p->ID;
    $steps = [];
    foreach ((array) batch_f('steps', $id) as $s) {
        if (!is_array($s) || empty($s['title'])) continue;
        $steps[] = ['time' => batch_str($s['time'] ?? null), 'title' => $s['title'], 'body' => (string) ($s['body'] ?? '')];
    }
    $tips = [];
    foreach ((array) batch_f('tips', $id) as $t) {
        $txt = is_array($t) ? batch_str($t['text'] ?? null) : batch_str($t);
        if ($txt) $tips[] = $txt;
    }
    $img = batch_thumb($id);
    return [
        '_id'       => (string) $id,
        'name'      => get_the_title($p),
        'slug'      => $p->post_name,
        'tagline'   => (string) (batch_f('tagline', $id) ?: ''),
        'intro'     => batch_str(batch_f('intro', $id)),
        'ratio'     => batch_str(batch_f('ratio', $id)),
        'grind'     => batch_str(batch_f('grind', $id)),
        'waterTemp' => batch_str(batch_f('waterTemp', $id)),
        'totalTime' => batch_str(batch_f('totalTime', $id)),
        'gradient'  => batch_str(batch_f('guideGradient', $id)),
        'image'     => $img ? ['url' => $img['url']] : null,
        'steps'     => $steps,
        'tips'      => $tips,
    ];
}

function batch_team($p)
{
    $id = $p->ID;
    $img = batch_thumb($id);
    return [
        '_id'   => (string) $id,
        'name'  => get_the_title($p),
        'role'  => batch_str(batch_f('role', $id)),
        'photo' => $img ? ['url' => $img['url']] : null,
    ];
}

/**
 * Convert post HTML (Gutenberg / classic) into Portable-Text-like blocks so
 * the site's existing journal adapter works unchanged.
 */
function batch_html_to_blocks($html)
{
    $html = trim((string) $html);
    if ($html === '') return [];
    $html = preg_replace('/<!--.*?-->/s', '', $html); // drop Gutenberg block comments

    $doc = new DOMDocument();
    libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8"?><div id="batch-root">' . $html . '</div>');
    libxml_clear_errors();
    $root = $doc->getElementById('batch-root');
    if (!$root) return [];

    $blocks = [];
    $block = function ($style, $text, $listItem = null) {
        $b = ['_type' => 'block', 'style' => $style, 'children' => [['_type' => 'span', 'text' => $text]]];
        if ($listItem) $b['listItem'] = $listItem;
        return $b;
    };
    $clean = fn($s) => trim(preg_replace('/\s+/u', ' ', $s));

    $walk = function ($node) use (&$walk, &$blocks, $block, $clean, $doc) {
        foreach ($node->childNodes as $el) {
            if ($el->nodeType === XML_TEXT_NODE) {
                $t = $clean($el->textContent);
                if ($t !== '') $blocks[] = $block('normal', $t);
                continue;
            }
            if ($el->nodeType !== XML_ELEMENT_NODE) continue;
            $tag = strtolower($el->nodeName);
            switch ($tag) {
                case 'h1': case 'h2': case 'h3': case 'h4':
                    $t = $clean($el->textContent);
                    if ($t !== '') $blocks[] = $block('h2', $t);
                    break;
                case 'blockquote':
                    $t = $clean($el->textContent);
                    if ($t !== '') $blocks[] = $block('blockquote', $t);
                    break;
                case 'ul': case 'ol':
                    foreach ($el->getElementsByTagName('li') as $li) {
                        $t = $clean($li->textContent);
                        if ($t !== '') $blocks[] = $block('normal', $t, $tag === 'ol' ? 'number' : 'bullet');
                    }
                    break;
                case 'figure': case 'img':
                    $img = $tag === 'img' ? $el : $el->getElementsByTagName('img')->item(0);
                    if ($img) {
                        $cap = $el->getElementsByTagName('figcaption')->item(0);
                        $blocks[] = ['_type' => 'image', 'asset' => ['url' => $img->getAttribute('src')], 'caption' => $cap ? $clean($cap->textContent) : null];
                    } else {
                        $walk($el);
                    }
                    break;
                case 'p':
                    $t = $clean($el->textContent);
                    if ($t !== '') $blocks[] = $block('normal', $t);
                    break;
                default:
                    $walk($el);
            }
        }
    };
    $walk($root);
    return $blocks;
}

function batch_journal_card($p)
{
    $id = $p->ID;
    $cover = batch_thumb($id);
    return [
        '_id'           => (string) $id,
        'title'         => get_the_title($p),
        'slug'          => $p->post_name,
        'category'      => batch_str(batch_f('journalCategory', $id)),
        'excerpt'       => (string) ($p->post_excerpt ?: wp_trim_words(wp_strip_all_tags($p->post_content), 30)),
        'publishedAt'   => get_post_time(DATE_ATOM, true, $p),
        'readTime'      => batch_str(batch_f('readTime', $id)),
        'author'        => batch_str(batch_f('author', $id)),
        'coverGradient' => batch_str(batch_f('coverGradient', $id)),
        'coverImage'    => $cover,
    ];
}

function batch_journal_full($p)
{
    $card = batch_journal_card($p);
    $related = [];
    foreach ((array) batch_f('related', $p->ID) as $rid) {
        $rp = get_post(is_object($rid) ? $rid->ID : (int) $rid);
        if ($rp && $rp->post_status === 'publish') $related[] = batch_journal_card($rp);
    }
    $card['body'] = batch_html_to_blocks(apply_filters('the_content', $p->post_content));
    $card['related'] = $related ?: null;
    return $card;
}

function batch_settings()
{
    $o = 'option';
    return [
        'title'        => batch_str(batch_f('siteTitle', $o)),
        'description'  => batch_str(batch_f('siteDescription', $o)),
        'contactPhone' => batch_str(batch_f('contactPhone', $o)),
        'contactEmail' => batch_str(batch_f('contactEmail', $o)),
        'address'      => batch_str(batch_f('address', $o)),
        'hours'        => batch_str(batch_f('hours', $o)),
        'instagram'    => batch_str(batch_f('instagram', $o)),
        'telegram'     => batch_str(batch_f('telegram', $o)),
        'facebook'     => batch_str(batch_f('facebook', $o)),
        'promoBarText' => batch_str(batch_f('promoBarText', $o)),
        'logoBlack'    => batch_img_from_field(batch_f('logoBlack', $o)),
        'logoWhite'    => batch_img_from_field(batch_f('logoWhite', $o)),
        'favicon'      => batch_img_from_field(batch_f('favicon', $o)),
        'ogImage'      => batch_img_from_field(batch_f('ogImage', $o)),
        'visitPhoto'   => batch_img_from_field(batch_f('visitPhoto', $o)),
    ];
}

/* -------------------------------------------------------------------------
 * REST routes: /wp-json/batch/v1/...
 * ---------------------------------------------------------------------- */

function batch_response($data)
{
    // Never let LiteSpeed / CDN cache these — the site caches on its side,
    // and order pricing must always read live prices.
    do_action('litespeed_control_set_nocache', 'batch headless api');
    $res = rest_ensure_response($data);
    $res->header('Cache-Control', 'no-store, max-age=0');
    return $res;
}

function batch_by_slug($cpt, $slug)
{
    $found = get_posts(['post_type' => $cpt, 'name' => sanitize_title($slug), 'post_status' => 'publish', 'posts_per_page' => 1]);
    return $found[0] ?? null;
}

add_action('rest_api_init', function () {
    $ns = 'batch/v1';
    $public = ['permission_callback' => '__return_true'];

    register_rest_route($ns, '/products', $public + ['methods' => 'GET', 'callback' => function ($req) {
        $extra = ['orderby' => 'title', 'order' => 'ASC'];
        $slugs = $req->get_param('slugs');
        if ($slugs) $extra['post_name__in'] = array_map('sanitize_title', array_filter(explode(',', $slugs)));
        return batch_response(array_map('batch_product', batch_posts('batch_product', $extra)));
    }]);
    register_rest_route($ns, '/products/(?P<slug>[^/]+)', $public + ['methods' => 'GET', 'callback' => function ($req) {
        $p = batch_by_slug('batch_product', $req['slug']);
        return batch_response($p ? batch_product($p) : null);
    }]);
    register_rest_route($ns, '/banners', $public + ['methods' => 'GET', 'callback' => fn() => batch_response(array_map('batch_banner', batch_posts('batch_banner')))]);
    register_rest_route($ns, '/categories', $public + ['methods' => 'GET', 'callback' => fn() => batch_response(array_map('batch_category', batch_posts('batch_category')))]);
    register_rest_route($ns, '/brew-guides', $public + ['methods' => 'GET', 'callback' => fn() => batch_response(array_map('batch_brew_guide', batch_posts('batch_brew_guide')))]);
    register_rest_route($ns, '/brew-guides/(?P<slug>[^/]+)', $public + ['methods' => 'GET', 'callback' => function ($req) {
        $p = batch_by_slug('batch_brew_guide', $req['slug']);
        return batch_response($p ? batch_brew_guide($p) : null);
    }]);
    register_rest_route($ns, '/team', $public + ['methods' => 'GET', 'callback' => fn() => batch_response(array_map('batch_team', batch_posts('batch_team')))]);
    register_rest_route($ns, '/journal', $public + ['methods' => 'GET', 'callback' => fn() => batch_response(array_map('batch_journal_card', batch_posts('post', ['orderby' => 'date', 'order' => 'DESC'])))]);
    register_rest_route($ns, '/journal/(?P<slug>[^/]+)', $public + ['methods' => 'GET', 'callback' => function ($req) {
        $p = batch_by_slug('post', $req['slug']);
        return batch_response($p ? batch_journal_full($p) : null);
    }]);
    register_rest_route($ns, '/settings', $public + ['methods' => 'GET', 'callback' => fn() => batch_response(batch_settings())]);

    // Promo codes are NOT public — only the site's server (application
    // password) may look one up, so the list of codes can't be scraped.
    register_rest_route($ns, '/promo/(?P<code>[^/]+)', [
        'methods'             => 'GET',
        'permission_callback' => fn() => current_user_can('edit_posts'),
        'callback'            => function ($req) {
            $code = strtoupper(trim((string) $req['code']));
            if ($code === '' || strlen($code) > 50) return batch_response(null);
            $match = null;
            foreach (batch_posts('batch_promo') as $p) {
                if (strtoupper(trim(get_the_title($p))) === $code) { $match = $p; break; }
            }
            if (!$match) return batch_response(null);
            $id = $match->ID;
            $active = batch_f('active', $id);
            return batch_response([
                'code'          => $code,
                'discountType'  => batch_str(batch_f('discountType', $id)) ?? 'percent',
                'discountValue' => batch_num(batch_f('discountValue', $id)) ?? 0,
                'active'        => ($active === null || $active === '') ? true : (bool) $active,
                'startsAt'      => batch_iso(batch_f('startsAt', $id)),
                'expiresAt'     => batch_iso(batch_f('expiresAt', $id)),
                'minSubtotal'   => batch_num(batch_f('minSubtotal', $id)),
            ]);
        },
    ]);
});

/* -------------------------------------------------------------------------
 * One-off importer (used by the Sanity → WordPress migration script).
 * Admin-only. Upserts by the original Sanity id.
 *
 * Any value shaped {"__image": "<url>"} is downloaded into the media
 * library (deduplicated by source URL) and replaced by its attachment id.
 * {"__slugs": [...]} is resolved to the ids of published posts.
 * ---------------------------------------------------------------------- */

function batch_sideload($url)
{
    $url = esc_url_raw($url);
    if (!$url) return 0;
    $existing = get_posts(['post_type' => 'attachment', 'post_status' => 'any', 'posts_per_page' => 1, 'fields' => 'ids',
        'meta_key' => '_batch_source_url', 'meta_value' => $url]);
    if ($existing) return (int) $existing[0];
    require_once ABSPATH . 'wp-admin/includes/media.php';
    require_once ABSPATH . 'wp-admin/includes/file.php';
    require_once ABSPATH . 'wp-admin/includes/image.php';
    $id = media_sideload_image($url, 0, null, 'id');
    if (is_wp_error($id)) return 0;
    update_post_meta($id, '_batch_source_url', $url);
    return (int) $id;
}

function batch_resolve($v)
{
    if (!is_array($v)) return $v;
    if (array_key_exists('__image', $v)) {
        $id = batch_sideload((string) $v['__image']);
        if ($id && !empty($v['alt'])) update_post_meta($id, '_wp_attachment_image_alt', sanitize_text_field($v['alt']));
        return $id ?: null;
    }
    if (array_key_exists('__slugs', $v)) {
        $ids = [];
        foreach ((array) $v['__slugs'] as $s) {
            $p = batch_by_slug('post', (string) $s);
            if ($p) $ids[] = $p->ID;
        }
        return $ids;
    }
    return array_map('batch_resolve', $v);
}

function batch_field_keys($post_type)
{
    $groups = acf_get_field_groups($post_type === 'option' ? ['options_page' => 'batch-settings'] : ['post_type' => $post_type]);
    $map = [];
    foreach ($groups as $g) {
        foreach (acf_get_fields($g['key']) as $f) {
            if (!empty($f['name'])) $map[$f['name']] = $f['key'];
        }
    }
    return $map;
}

add_action('rest_api_init', function () {
    register_rest_route('batch/v1', '/import', [
        'methods'             => 'POST',
        'permission_callback' => fn() => current_user_can('manage_options'),
        'callback'            => function ($req) {
            if (!function_exists('update_field')) return new WP_Error('batch_no_scf', 'Secure Custom Fields is not active', ['status' => 500]);
            $d = $req->get_json_params();
            $fields = batch_resolve($d['fields'] ?? []);

            if (!empty($d['option'])) {
                $keys = batch_field_keys('option');
                foreach ($fields as $name => $val) {
                    if (isset($keys[$name])) update_field($keys[$name], $val, 'option');
                }
                return ['ok' => true, 'option' => true];
            }

            $pt = sanitize_key($d['post_type'] ?? '');
            if ($pt !== 'post' && !isset(BATCH_TYPES[$pt])) return new WP_Error('batch_bad_type', 'Unknown post type', ['status' => 400]);

            $sid = sanitize_text_field($d['sanity_id'] ?? '');
            $found = $sid ? get_posts(['post_type' => $pt, 'post_status' => 'any', 'posts_per_page' => 1, 'fields' => 'ids',
                'meta_key' => '_batch_sanity_id', 'meta_value' => $sid]) : [];

            $postarr = [
                'post_type'   => $pt,
                'post_title'  => wp_strip_all_tags((string) ($d['title'] ?? '')),
                'post_name'   => sanitize_title((string) ($d['slug'] ?? '')),
                'post_status' => ($d['status'] ?? 'publish') === 'draft' ? 'draft' : 'publish',
                'menu_order'  => (int) ($d['menu_order'] ?? 0),
            ];
            if (isset($d['content'])) $postarr['post_content'] = wp_kses_post((string) $d['content']);
            if (isset($d['excerpt'])) $postarr['post_excerpt'] = sanitize_textarea_field((string) $d['excerpt']);
            if (!empty($d['date'])) {
                $postarr['post_date_gmt'] = gmdate('Y-m-d H:i:s', strtotime((string) $d['date']));
                $postarr['post_date'] = get_date_from_gmt($postarr['post_date_gmt']);
            }
            if ($found) $postarr['ID'] = (int) $found[0];

            $id = wp_insert_post($postarr, true);
            if (is_wp_error($id)) return $id;
            if ($sid) update_post_meta($id, '_batch_sanity_id', $sid);

            if (array_key_exists('featured', $d)) {
                $thumb = batch_resolve($d['featured']);
                if ($thumb) set_post_thumbnail($id, $thumb);
                else delete_post_thumbnail($id);
            }

            $keys = batch_field_keys($pt);
            $skipped = [];
            foreach ($fields as $name => $val) {
                if (isset($keys[$name])) update_field($keys[$name], $val, $id);
                else $skipped[] = $name;
            }
            return ['ok' => true, 'id' => $id, 'slug' => get_post_field('post_name', $id), 'skipped' => $skipped];
        },
    ]);
});

/* -------------------------------------------------------------------------
 * On save → ping the site so it refreshes its cache right away
 * ---------------------------------------------------------------------- */

function batch_ping_site($type, $slug = null)
{
    $url = batch_str(batch_f('revalidateUrl', 'option'));
    $secret = batch_str(batch_f('revalidateSecret', 'option'));
    if (!$url || !$secret) return;
    wp_remote_post($url, [
        'timeout'  => 5,
        'blocking' => false,
        'headers'  => ['Content-Type' => 'application/json', 'x-batch-secret' => $secret],
        'body'     => wp_json_encode(['_type' => $type, 'slug' => $slug]),
    ]);
}

function batch_tag_for_post_type($pt)
{
    if ($pt === 'post') return 'journalPost';
    return isset(BATCH_TYPES[$pt]) ? BATCH_TYPES[$pt][0] : null;
}

add_action('save_post', function ($post_id, $post) {
    if (wp_is_post_revision($post_id) || wp_is_post_autosave($post_id)) return;
    $tag = batch_tag_for_post_type($post->post_type);
    if ($tag) batch_ping_site($tag, $post->post_name ?: null);
}, 99, 2);

add_action('before_delete_post', function ($post_id) {
    $post = get_post($post_id);
    if (!$post) return;
    $tag = batch_tag_for_post_type($post->post_type);
    if ($tag) batch_ping_site($tag, $post->post_name ?: null);
});

add_action('acf/save_post', function ($post_id) {
    if ($post_id === 'options') batch_ping_site('siteSettings');
}, 20);

/* -------------------------------------------------------------------------
 * Admin list tables: photo, category, prices, stock at a glance
 * ---------------------------------------------------------------------- */

const BATCH_CATEGORY_LABELS = ['beans' => 'Кава в зернах', 'drip' => 'Дріп-пакети', 'capsules' => 'Капсули', 'gear' => 'Аксесуари', 'grinders' => 'Млинки', 'gifts' => 'Подарункові сети'];

function batch_admin_thumb($url)
{
    if (!$url) return '<span style="display:inline-block;width:56px;height:56px;border-radius:8px;background:#eee"></span>';
    return '<img src="' . esc_url($url) . '" style="width:56px;height:56px;object-fit:cover;border-radius:8px;display:block" loading="lazy" alt="">';
}

add_action('admin_head', function () {
    echo '<style>.column-batch_photo{width:72px}.column-batch_cat{width:140px}.column-batch_stock{width:110px}.column-batch_badge{width:110px}.column-batch_price{width:260px}.batch-price{display:block;line-height:1.6}.batch-price b{font-weight:600}</style>';
});

add_filter('manage_batch_product_posts_columns', function ($cols) {
    return [
        'cb'          => $cols['cb'],
        'batch_photo' => 'Фото',
        'title'       => 'Назва',
        'batch_cat'   => 'Категорія',
        'batch_price' => 'Ціни',
        'batch_stock' => 'Наявність',
        'batch_badge' => 'Бейдж',
    ];
});

add_action('manage_batch_product_posts_custom_column', function ($col, $id) {
    switch ($col) {
        case 'batch_photo':
            $url = null;
            foreach ((array) batch_f('gallery', $id) as $g) {
                $img = is_array($g) ? ($g['image'] ?? null) : null;
                if (is_array($img)) { $url = $img['sizes']['thumbnail'] ?? $img['url'] ?? null; break; }
                if (is_numeric($img)) { $url = wp_get_attachment_image_url((int) $img, 'thumbnail'); break; }
            }
            echo batch_admin_thumb($url);
            break;
        case 'batch_cat':
            $c = batch_f('category', $id);
            echo esc_html(BATCH_CATEGORY_LABELS[$c] ?? ($c ?: '—'));
            break;
        case 'batch_price':
            $rows = [];
            foreach ((array) batch_f('weights', $id) as $w) {
                if (!is_array($w)) continue;
                $line = '<span class="batch-price">' . esc_html($w['label'] ?? '') . ' — <b>' . esc_html(number_format((float) ($w['price'] ?? 0), 0, '', ' ')) . ' ₴</b>';
                if (!empty($w['wholesalePrice'])) $line .= ' <span style="color:#888">(гурт ' . esc_html(number_format((float) $w['wholesalePrice'], 0, '', ' ')) . ' ₴)</span>';
                $rows[] = $line . '</span>';
            }
            echo $rows ? implode('', $rows) : '<span style="color:#b32d2e">немає цін</span>';
            break;
        case 'batch_stock':
            $in = batch_f('inStock', $id);
            $yes = ($in === null || $in === '') ? true : (bool) $in;
            echo $yes ? '<span style="color:#1a7f37">● В наявності</span>' : '<span style="color:#b32d2e">● Немає</span>';
            break;
        case 'batch_badge':
            echo esc_html(batch_f('badge', $id) ?: '—');
            break;
    }
}, 10, 2);

// Category filter dropdown above the product list.
add_action('restrict_manage_posts', function ($post_type) {
    if ($post_type !== 'batch_product') return;
    $current = sanitize_key($_GET['batch_cat'] ?? '');
    echo '<select name="batch_cat"><option value="">Усі категорії</option>';
    foreach (BATCH_CATEGORY_LABELS as $k => $label) {
        printf('<option value="%s"%s>%s</option>', esc_attr($k), selected($current, $k, false), esc_html($label));
    }
    echo '</select>';
});

add_action('pre_get_posts', function ($q) {
    if (!is_admin() || !$q->is_main_query() || $q->get('post_type') !== 'batch_product') return;
    $cat = sanitize_key($_GET['batch_cat'] ?? '');
    if ($cat) $q->set('meta_query', [['key' => 'category', 'value' => $cat]]);
    if (!$q->get('orderby')) { $q->set('orderby', 'title'); $q->set('order', 'ASC'); }
});

// Thumbnail + order columns for the image-based types.
foreach (['batch_banner', 'batch_category', 'batch_brew_guide', 'batch_team'] as $cpt) {
    add_filter("manage_{$cpt}_posts_columns", function ($cols) {
        $out = ['cb' => $cols['cb'], 'batch_photo' => 'Фото', 'title' => $cols['title'], 'batch_order' => 'Порядок'];
        return $out;
    });
    add_action("manage_{$cpt}_posts_custom_column", function ($col, $id) {
        if ($col === 'batch_photo') echo batch_admin_thumb(get_the_post_thumbnail_url($id, 'thumbnail') ?: null);
        if ($col === 'batch_order') echo (int) get_post_field('menu_order', $id);
    }, 10, 2);
}

// Promo codes: show the rule next to the code.
add_filter('manage_batch_promo_posts_columns', fn($cols) => ['cb' => $cols['cb'], 'title' => 'Код', 'batch_rule' => 'Знижка', 'batch_active' => 'Статус']);
add_action('manage_batch_promo_posts_custom_column', function ($col, $id) {
    if ($col === 'batch_rule') {
        $v = batch_num(batch_f('discountValue', $id)) ?? 0;
        echo esc_html(batch_f('discountType', $id) === 'fixed' ? "−{$v} ₴" : "−{$v}%");
        $min = batch_num(batch_f('minSubtotal', $id));
        if ($min) echo '<br><span style="color:#888">від ' . esc_html($min) . ' ₴</span>';
    }
    if ($col === 'batch_active') {
        $a = batch_f('active', $id);
        echo (($a === null || $a === '') ? true : (bool) $a) && get_post_status($id) === 'publish'
            ? '<span style="color:#1a7f37">● Активний</span>' : '<span style="color:#888">● Вимкнений</span>';
    }
}, 10, 2);

// Show a short hint above the product list so editors know where things live.
add_action('admin_notices', function () {
    if (!function_exists('acf_add_local_field_group')) {
        echo '<div class="notice notice-error"><p><b>BATCH:</b> встановіть і активуйте плагін <b>Secure Custom Fields</b> — без нього поля товарів не з\'являться.</p></div>';
    }
});
