<?php

use Illuminate\Support\Facades\Route;
use App\Http\Controllers\StatementController;
use App\Http\Controllers\Api\V1\UserController;
use App\Http\Controllers\ExportTableController;
use App\Http\Middleware\RestrictPublicApi;
use App\Http\Middleware\ChangeLocaleFromHeader;
use App\Http\Controllers\Api\V1\MediaController;
use App\Http\Controllers\Api\V1\PublicClubController;
use LaravelJsonApi\Laravel\Facades\JsonApiRoute;
use LaravelJsonApi\Laravel\Routing\ActionRegistrar;
use App\Http\Controllers\Api\V1\MembershipController;
use App\Http\Controllers\FinancialStatementController;
use LaravelJsonApi\Laravel\Http\Controllers\JsonApiController;
use App\Http\Controllers\Api\V1\StatementController as V1StatementController;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| Here is where you can register API routes for your application. These
| routes are loaded by the RouteServiceProvider and all of them will
| be assigned to the "api" middleware group. Make something great!
|
*/

Route::middleware(['auth:sanctum', ChangeLocaleFromHeader::class])
    ->prefix('v1')
    ->group(function () {
        Route::post('upload/media', [MediaController::class, 'upload'])->middleware('throttle:30,1');
        Route::get('media/{media}/download', [MediaController::class, 'download'])->name('media.download');
        Route::get('media/{media}/preview', [MediaController::class, 'preview'])->name('media.preview');
        Route::post('import/statements', [StatementController::class, 'import']);
        Route::post('export/financial-statement', [FinancialStatementController::class, 'export']);
        Route::post('export/table', [ExportTableController::class, 'export']);
    });

Route::middleware([ChangeLocaleFromHeader::class, RestrictPublicApi::class])
    ->prefix('v1/public')
    ->group(function () {
        Route::get('clubs/{slug}', [PublicClubController::class, 'show']);
        Route::post('clubs/{slug}/membership-applications', [PublicClubController::class, 'apply']);
    });

JsonApiRoute::server('v1')
    ->prefix('v1')
    ->middleware(ChangeLocaleFromHeader::class)
    ->resources(function ($server) {
        $server->resource('memberships', MembershipController::class)
            ->only('index', 'show', 'store', 'update', 'destroy')
            ->actions('-actions', function (ActionRegistrar $actions) {
                $actions->withId()->post('apply');
            });

        $server->resource('membership-types', JsonApiController::class)
            ->only('index', 'show', 'store', 'update', 'destroy');

        $server->resource('members', JsonApiController::class)
            ->relationships(function ($relations) {
                $relations->hasMany('divisions', JsonApiController::class);
            })
            ->only('index', 'show', 'store', 'update', 'destroy');

        $server->resource('divisions', JsonApiController::class)
            ->only('index', 'show', 'store', 'update', 'destroy');

        $server->resource('clubs', JsonApiController::class)
            ->relationships(function ($relations) {
                $relations->hasMany('membershipTypes', JsonApiController::class);
                $relations->hasMany('divisions', JsonApiController::class);
                $relations->hasMany('financeAccounts', JsonApiController::class);
            })
            ->only('index', 'show', 'update');

        $server->resource('users', UserController::class)
            ->only('index', 'show', 'login', 'logout', 'store', 'update', 'destroy')
            ->actions(function (ActionRegistrar $actions) {
                $actions->post('login')->middleware('throttle:login');
                $actions->post('logout');
                $actions->post('forgot-password')->middleware('throttle:auth');
                $actions->post('reset-password')->middleware('throttle:auth');
            });

        $server->resource('media', MediaController::class)
            ->only('destroy');

        $server->resource('permissions', JsonApiController::class)
            ->only('index');

        $server->resource('roles', JsonApiController::class)
            ->only('index');

        $server->resource('finance-contacts', JsonApiController::class)
            ->relationships(function ($relations) {
                $relations->hasMany('receipts', JsonApiController::class)->readOnly();
            })
            ->only('index', 'show', 'store', 'update', 'destroy');

        $server->resource('receipts', JsonApiController::class)
            ->only('index', 'show', 'store', 'update');

        $server->resource('finance-accounts', JsonApiController::class)
            ->relationships(function ($relations) {
                $relations->hasOne('club', JsonApiController::class);
                $relations->hasMany('statements', JsonApiController::class);
            })
            ->only('index', 'show', 'store', 'update');

        $server->resource('transactions', JsonApiController::class)
            ->relationships(function ($relations) {
                $relations->hasOne('statement', JsonApiController::class);
            })
            ->only('index', 'show');

        $server->resource('statements', V1StatementController::class)
            ->relationships(function ($relations) {
                $relations->hasOne('financeAccount', JsonApiController::class);
                $relations->hasMany('transactions', JsonApiController::class);
            })
            ->only('index', 'show', 'store', 'update');

        $server->resource('tax-accounts', JsonApiController::class)
            ->only('index', 'show', 'store', 'update', 'destroy');

        $server->resource('payment-periods', JsonApiController::class)
            ->only('index');

        $server->resource('division-membership-types', JsonApiController::class)
            ->only('store', 'destroy', 'update');
    });

Route::middleware(['auth:sanctum'])
    ->prefix('v1')
    ->group(function () {
        Route::get('two-factor', [\App\Http\Controllers\TwoFactorController::class, 'show']);
        Route::middleware('throttle:10,1')->group(function () {
            Route::post('two-factor', [\App\Http\Controllers\TwoFactorController::class, 'start']);
            Route::post('two-factor/confirm', [\App\Http\Controllers\TwoFactorController::class, 'confirm']);
            Route::post('two-factor/codes', [\App\Http\Controllers\TwoFactorController::class, 'codes']);
            Route::delete('two-factor', [\App\Http\Controllers\TwoFactorController::class, 'destroy']);
        });
        Route::get('tools/access', [\App\Http\Controllers\ToolsController::class, 'access']);
        Route::get('tools/mail', [\App\Http\Controllers\ToolsMailController::class, 'show']);
        Route::get('tools/backup', [\App\Http\Controllers\ToolsBackupController::class, 'show']);
        Route::post('tools/mail', [\App\Http\Controllers\ToolsMailController::class, 'send']);
        Route::post('tools/mail-file', [\App\Http\Controllers\ToolsMailController::class, 'upload']);
        Route::get('tools/transactions', [\App\Http\Controllers\ToolsController::class, 'transactions']);
        Route::get('tools/bank-transactions', [\App\Http\Controllers\BankTransactionController::class, 'show']);
        Route::post('tools/bank-transactions', [\App\Http\Controllers\BankTransactionController::class, 'store']);
        Route::get('tools/finances', [\App\Http\Controllers\ToolsController::class, 'finances']);
        Route::get('tools/work-charges', [\App\Http\Controllers\ToolsController::class, 'workCharges']);
        Route::post('tools/memberships', [\App\Http\Controllers\ToolsController::class, 'memberships']);
        Route::get('member-records/options', [\App\Http\Controllers\MemberRecordController::class, 'options']);
        Route::get('member-records/statistics', [\App\Http\Controllers\MemberRecordController::class, 'statistics']);
        Route::post('member-records/bulk', \App\Http\Controllers\MemberBulkController::class);
        Route::post('member-records/type-order', \App\Http\Controllers\MembershipTypeOrderController::class);
        Route::get('member-records/age-classes', [\App\Http\Controllers\AgeClassController::class, 'show']);
        Route::post('member-records/age-classes', [\App\Http\Controllers\AgeClassController::class, 'update']);
        Route::post('member-records', [\App\Http\Controllers\MemberRecordController::class, 'store']);
        Route::post('member-records/{id}', [\App\Http\Controllers\MemberRecordController::class, 'update'])->whereNumber('id');
        Route::get('work-hours', [\App\Http\Controllers\WorkHoursController::class, 'index']);
        Route::post('work-hours', [\App\Http\Controllers\WorkHoursController::class, 'store']);
        Route::post('work-hours/release', [\App\Http\Controllers\WorkHoursController::class, 'release']);
        Route::delete('work-hours/release', [\App\Http\Controllers\WorkHoursController::class, 'withdraw']);
        Route::post('work-hours/rules', [\App\Http\Controllers\WorkHoursController::class, 'saveRules']);
        Route::post('work-hours/members/{id}', [\App\Http\Controllers\WorkHoursController::class, 'exempt'])->whereNumber('id');
        Route::delete('work-hours/{id}', [\App\Http\Controllers\WorkHoursController::class, 'destroy'])->whereNumber('id');
        Route::get('member-documents/{id}', [\App\Http\Controllers\MemberDocumentController::class, 'index'])->whereNumber('id');
        Route::post('member-documents/{id}', [\App\Http\Controllers\MemberDocumentController::class, 'store'])->whereNumber('id');
        Route::get('member-documents/{id}/{media}', [\App\Http\Controllers\MemberDocumentController::class, 'download'])->whereNumber(['id', 'media']);
        Route::delete('member-documents/{id}/{media}', [\App\Http\Controllers\MemberDocumentController::class, 'destroy'])->whereNumber(['id', 'media']);
        Route::get('supervisors', [\App\Http\Controllers\SupervisorController::class, 'index']);
        Route::get('supervisors/{id}', [\App\Http\Controllers\SupervisorController::class, 'show'])->whereNumber('id');
        Route::post('supervisors/{id}', [\App\Http\Controllers\SupervisorController::class, 'update'])->whereNumber('id');
        Route::post('supervisors/{id}/proofs', [\App\Http\Controllers\SupervisorController::class, 'upload'])->whereNumber('id');
        Route::get('supervisors/{id}/proofs/{media}', [\App\Http\Controllers\SupervisorController::class, 'download'])->whereNumber(['id', 'media']);
        Route::delete('supervisors/{id}/proofs/{media}', [\App\Http\Controllers\SupervisorController::class, 'destroy'])->whereNumber(['id', 'media']);
        Route::post('member-records/{id}/number', [\App\Http\Controllers\MemberRecordController::class, 'number'])->whereNumber('id');
        Route::get('trainings', [\App\Http\Controllers\TrainingController::class, 'index']);
        Route::post('trainings', [\App\Http\Controllers\TrainingController::class, 'store']);
        Route::post('trainings/tournament/match', [\App\Http\Controllers\TrainingController::class, 'matchTournament']);
        Route::post('trainings/tournament', [\App\Http\Controllers\TrainingController::class, 'storeTournament']);
        Route::patch('trainings/{id}', [\App\Http\Controllers\TrainingController::class, 'update'])->whereNumber('id');
        Route::get('trainings/years/{year}', [\App\Http\Controllers\TrainingController::class, 'year'])->where('year', '20\d\d');
        Route::delete('trainings/{id}', [\App\Http\Controllers\TrainingController::class, 'destroy'])->whereNumber('id');
        Route::get('trainings/members/{id}', [\App\Http\Controllers\TrainingController::class, 'show'])->whereNumber('id');
        Route::get('weapon-licenses', [\App\Http\Controllers\WeaponLicenseController::class, 'index']);
        Route::post('weapon-licenses', [\App\Http\Controllers\WeaponLicenseController::class, 'store']);
        Route::get('weapon-licenses/{id}', [\App\Http\Controllers\WeaponLicenseController::class, 'show'])->whereNumber('id');
        Route::post('weapon-licenses/{id}', [\App\Http\Controllers\WeaponLicenseController::class, 'update'])->whereNumber('id');
        Route::post('weapon-licenses/{id}/mail', [\App\Http\Controllers\WeaponLicenseController::class, 'mail'])->whereNumber('id');
        Route::delete('weapon-licenses/{id}', [\App\Http\Controllers\WeaponLicenseController::class, 'destroy'])->whereNumber('id');
        Route::get('change-log', [\App\Http\Controllers\ChangeLogController::class, 'index']);
        Route::post('tools/mandate-changes', [\App\Http\Controllers\ChangeLogController::class, 'mandates']);
        Route::get('tools/divisions', [\App\Http\Controllers\ToolsController::class, 'divisions']);
        Route::post('tools/paper', [\App\Http\Controllers\ToolsController::class, 'paper']);
        Route::get('tools/import', [\App\Http\Controllers\ToolsImportController::class, 'show']);
        Route::post('tools/import', [\App\Http\Controllers\ToolsImportController::class, 'store']);
        Route::get('tools/reminder', [\App\Http\Controllers\ToolsController::class, 'reminder']);
        Route::post('tools/reminder', [\App\Http\Controllers\ToolsController::class, 'saveReminder']);
    });
