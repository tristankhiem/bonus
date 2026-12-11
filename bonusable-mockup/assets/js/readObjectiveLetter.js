const readObjectiveLetter = (function () {
    const amountOptions = { roundingMethod: AutoNumeric.options.roundingMethod.halfUpSymmetric, unformatOnSubmit: true };
    const pctOption = { rawValueDivisor: 100, unformatOnSubmit: true, suffixText: '%' };
    const yearOption = {
        decimalPlaces: 0,
        digitGroupSeparator: '',
        unformatOnSubmit: true
    };
    const anYearObjects = [];
    const anAmountObjects = [];
    const anPctObjects = [];
    let analysesSelectedItems = new Map();
    var isSnapshotRunning = false;
    var runningStatusText = 'Running... Please wait until you see the complete time';

    return {
        init: init,
        toggleSubtable: toggleSubtable,
        reloadTable: reloadTable,
        renderAnalysisDetail: renderAnalysisDetail,
        saveResponseHandler: saveResponseHandler,
        onProfileChange: onProfileChange,
        onEmployeeNameChange: onEmployeeNameChange,
        onDeleteProfileSuccess: onDeleteProfileSuccess,
        onDeleteCommissionSuccess: onDeleteCommissionSuccess,
        initDeleteCommissionButtons: initDeleteCommissionButtons
    };

    function init() {
        loadTable();
        initAcceptButton();
        initDeleteButton();
        initCreateProfileManualButton();
        initDeleteCommissionButtons();
        initExtractButton();
        initExportAnalysisComparisonButton();
        initRefreshSnapshotButton();
        fetchSnapshotStatus();
    }

    function loadTable() {
        IdtGrid('analyses').init();
        const table = document.getElementById('analyses-table');
        table.addEventListener('reloadend', function (e) {
            initMainRows();
            initOrphanRow();
            initAnalysesCheckboxes();
            initDetailButtons('#analyses-grid');
            highlightRowByInputValue($('#analysis-id').val(), $('#is-parent').val());
        });
        reloadTable();
    }

    function initMainRows() {
        const gridTrs = document.querySelectorAll('#analyses-grid > table > tbody > tr');
        gridTrs.forEach(function (tr) {
            if (tr.classList.contains('details-row')) return;
            tr.classList.add('main-row');
        });
    }

    function reloadTable() {
        const grid = new AnalysesGrid();
        return grid.reload();
    }

    function toggleSubtable(button) {
        if (button) {
            button.classList.toggle('rotated');
        } else {
            console.error(`Element with ID '${button}' not found.`);
        }
        const parentRow = button.closest('tr');

        // Check if the next sibling is the details row
        const nextRow = parentRow.nextElementSibling;

        if (nextRow && nextRow.classList.contains('details-row')) {
            if (nextRow.style.display === 'none') {
                nextRow.style.display = '';
            } else {
                nextRow.style.display = 'none';
            }
            return;
        } else {
            // Create details row for the first time
            const newRow = document.createElement('tr');
            newRow.classList.add('details-row');
            newRow.id = `details-row-${button.id}`;

            const colSpan = parentRow.cells.length;

            const newCell = document.createElement('td');
            newCell.setAttribute('colspan', colSpan);

            const contentDiv = document.createElement('div');

            const subTable = $(`#${button.id}-subtable`);
            if (subTable.length > 0) {
                // remove <span> select2-container in subTable first avoid duplicate after loadAll Select2
                let select2Spans = subTable[0].querySelectorAll('span.select2-container');
                select2Spans.forEach(function (span) {
                    span.remove();
                });

                let clone = subTable.clone();
                clone.id = `${button.id}-subtable-clone`;
                contentDiv.innerHTML = clone[0].outerHTML;

                subTable.remove();
            } else {
                contentDiv.innerHTML = "There is no subtable available for this row.";
            }

            newCell.appendChild(contentDiv);
            newRow.appendChild(document.createElement('td')); // Empty cell for alignment
            newRow.appendChild(newCell);

            parentRow.after(newRow);
            MAF.Select2.loadAll(newRow);
            MAF.Tooltip.loadAll(newRow);
            initDetailButtons(`#details-row-${button.id}`);
            initAnalysesCheckboxes();
        }
    }

    function initAnalysesCheckboxes() {
        const selectAllCheckBox = $(`#analyses-select-all`);
        const allCheckBoxes = document.querySelectorAll(`.analyses-selection`);
        selectAllCheckBox.on('change', function () {
            let checkBoxsCurrentPage = document.querySelectorAll(`.analyses-selection`);
            checkBoxsCurrentPage.forEach(function (element) {
                element.checked = selectAllCheckBox.prop('checked');
                setSelectedItem(element);
            });
            countSelectedItems();
            showHideButtons();
        });
        allCheckBoxes.forEach(function (element) {
            element.addEventListener('change', function () {
                setSelectedItem(element);
                countSelectedItems();
                showHideButtons();
            });
            let id = element.value;
            if (analysesSelectedItems.has(id)) {
                element.checked = analysesSelectedItems.get(id)['isChecked'];
            }
        });
        countSelectedItems();
        showHideButtons();
    }

    function setSelectedItem(element) {
        analysesSelectedItems.set(element.value, {
            isChecked: element.checked,
            status: element.getAttribute('data-status'),
            childrenIds: element.getAttribute('data-children-ids')
        });
    }

    function countSelectedItems() {
        const selectAllCheckBox = $(`#analyses-select-all`);
        const allCheckBoxes = document.querySelectorAll(`.analyses-selection`);
        const selectedCount = $(`#analyses-selected-count`);

        let isAllChecked = allCheckBoxes.length === document.querySelectorAll(`.analyses-selection:checked`).length && allCheckBoxes.length > 0;
        selectAllCheckBox.prop('checked', isAllChecked);

        let count = Array.from(analysesSelectedItems.values()).filter(value => value['isChecked'] === true).length;
        selectedCount.text(count);
    }

    function showHideButtons() {
        validateAcceptButton();
        validateDeleteButton();
    }

    function validateAcceptButton() {
        const acceptButton = $(`#analysesAcceptBtn`);
        let selectedItems = Array.from(analysesSelectedItems.values()).filter(value => value['isChecked'] === true);
        let count = selectedItems.length;

        acceptButton.addClass('disabled').prop('disabled', true);

        if (count > 0) {
            let allReadyToCreate = selectedItems.every(value => value['status'] === 'ReadyToCreate' || value['status'] === 'Ok');
            if (allReadyToCreate) {
                acceptButton.removeClass('disabled').prop('disabled', false);
            }
        }
    }

    function executeAcceptAction() {
        const url = $('#accept-commission-button').data('url');
        
        const selectedAnalysisIds = [];
        Array.from(analysesSelectedItems.entries())
            .filter(([key, value]) => value['isChecked'] === true)
            .forEach(([key, value]) => {
                if (value['childrenIds']) {
                    value['childrenIds'].split(',').filter(id => id).forEach(id => {
                        if (!selectedAnalysisIds.includes(id)) {
                            selectedAnalysisIds.push(id);
                        }
                    });
                } else {
                    if (!selectedAnalysisIds.includes(key)) {
                        selectedAnalysisIds.push(key);
                    }
                }
            });

        $.post({
            url: url,
            data: JSON.stringify({
                analysisIds: selectedAnalysisIds
            }),
            contentType: 'application/json; charset=utf-8',
            dataType: 'json',
            beforeSend: function () {
                idtVisibilityHelper.toggleSpinner('analysesAcceptBtn');
            }
        })
            .done(function (response) {
                if (!response || !response.status) { return; }

                if (response.status === 'error') {
                    idtVisibilityHelper.showToast('error', response.message);
                }

                if (response.status === 'success') {
                    idtVisibilityHelper.showToast('success', response.message);

                    reloadTable();
                    analysesSelectedItems.clear();
                    validateAcceptButton();
                }
            })
            .fail(function (xhr, status, error) {
                let errorMessage = 'Failed to accept profiles.';
                if (xhr.responseJSON && xhr.responseJSON.message) {
                    errorMessage = xhr.responseJSON.message;
                }
                idtVisibilityHelper.showToast('error', errorMessage);
            }).always(function () {
                idtVisibilityHelper.toggleSpinner('analysesAcceptBtn');
            });
    }

    function validateDeleteButton() {
        const deleteButton = $(`#analysesDeleteBtn`);
        let count = Array.from(analysesSelectedItems.values()).filter(value => value['isChecked'] === true).length;
        if (count > 0) {
            deleteButton.removeClass('disabled').prop('disabled', false);
        } else {
            deleteButton.addClass('disabled').prop('disabled', true);
        }
    }

    function renderAnalysisDetail(myElem) {
        let container = 'analysis-detail';
        const detailContainer = document.getElementById(container);
        idtVisibilityHelper.hideElement('empty-analysis-detail');
        idtVisibilityHelper.toggleSpinner(container);
        const url = myElem.dataset.url;
        const analysisId = myElem.dataset.analysisId;
        const isParent = String(myElem.dataset.isParent).toLowerCase() === "true";
        const objectiveLetterId = myElem.dataset.objectiveLetterId;
        highlightRowByInputValue(analysisId, isParent);
        return $.get(url, { id: analysisId, isParent: isParent, objectiveLetterId: objectiveLetterId })
            .done(function (response) {
                if (response != null) {
                    if (!analysisId) {
                        reloadTable();
                    }
                    detailContainer.innerHTML = response;
                    MAF.Select2.loadAll(detailContainer);
                    initValidationRules();
                    formatNumber();
                }
                return Promise.resolve();
            })
            .error(function (xhr, status, error) {
                detailContainer.innerHTML = `<div class="alert alert-danger" role="alert">${error}</div>`;
                return Promise.reject(error);
            })
            .always(function () {
                idtVisibilityHelper.toggleSpinner(container);
            });
    }

    function saveResponseHandler(response, status, spinnerPrefix) {
        idtVisibilityHelper.toggleSpinner(spinnerPrefix);
        if (!response.responseJSON || !response.responseJSON.status) { return; }

        if (response.responseJSON.status === 'error') {
            $('#modalErrorMessage').html(response.responseJSON.message);
            idtVisibilityHelper.showToast('error', response.responseJSON.message);
        }
        if (response.responseJSON.status === 'success' && response.responseJSON.status !== '') {
            idtVisibilityHelper.showToast('success', response.responseJSON.message);
            renderAnalysisDetail({ dataset: response.responseJSON.data });
            reloadTable();
        }
    }

    function initDetailButtons(parent) {
        document.querySelectorAll(`${parent} .analysis-detail-button`).forEach(function (button) {
            let closetTr = button.closest('tr');
            let allClickables = closetTr.querySelectorAll('.clickable-row');
            allClickables.forEach(function (clickable) {
                //if (!button.dataset.analysisId) return;
                clickable.setAttribute('data-analysis-id', button.dataset.analysisId);
                clickable.setAttribute('data-url', button.dataset.url);
                clickable.setAttribute('data-is-parent', button.dataset.isParent);
                clickable.setAttribute('data-objective-letter-id', button.dataset.objectiveLetterId);
                clickable.addEventListener('click', function () {
                    renderAnalysisDetail(clickable);
                });
            });
        });
    }

    function isPercentValid(value) {
        if (typeof value !== 'string' && typeof value !== 'number') return false;
        let str = String(value).trim();
        if (str.endsWith('%')) {
            str = str.slice(0, -1).trim();
        }
        str = str.replace(/,/g, '');
        const num = parseFloat(str);
        return !isNaN(num) && num > 0 && num <= 100;
    }

    function validateField(fieldConfig) {
        const warningMessage = 'Conflicted values exist';

        const element = $(`#${fieldConfig.id}`);
        if (!element.length) return true;

        let isSelect2 = element.hasClass('select2-hidden-accessible');
        let value = isSelect2 ? element.select2('val') : element.val();
        let haveWarning = element.hasClass('input-warning');

        // Find or create error container
        let errorContainer;
        const valueGroup = element.closest('.detail-value-group');
        errorContainer = valueGroup.find('> .detail-error');
        if (!errorContainer.length) {
            errorContainer = $('<div class="detail-error"></div>');
            valueGroup.prepend(errorContainer);
        }

        function buildTooltip(message) {
            return `<span data-toggle="tooltip" data-placement="top" title data-original-title="${message}"><i class="fa fa-exclamation-circle" aria-hidden="true"></i></span>`;
        }

        // Test all rules
        for (const rule of fieldConfig.rules) {
            if (!rule.test(value)) {
                element.addClass('input-error');
                errorContainer.html(buildTooltip(rule.message));
                MAF.Tooltip.loadAll(errorContainer);
                return false;
            }
        }

        // All rules passed
        element.removeClass('input-error');
        errorContainer.html('');

        // If warning
        if (haveWarning) {
            errorContainer.html(buildTooltip(warningMessage));
            MAF.Tooltip.loadAll(errorContainer);
        }

        return true;
    }

    // Validate all fields
    function validateAllFields() {
        const validationRules = getValidationRules();
        let isValid = true;
        validationRules.forEach(field => {
            if (!validateField(field)) {
                isValid = false;
            }
        });
        return isValid;
    }

    function validateToMovingFields() {
        const analysisId = $('#analysis-id').val();
        const fieldsToValidate = [
            `${analysisId}-name`,
            `${analysisId}-entity`,
            `${analysisId}-function`,
            `${analysisId}-closing-year`
        ];
        let isValid = true;
        fieldsToValidate.forEach(fieldId => {
            if (!validateFieldById(fieldId)) {
                isValid = false;
            }
        });
        return isValid;
    }

    function getValidationRules() {
        const analysisId = $('#analysis-id').val();
        const compulsoryMessage = 'This field is compulsory';
        const legalNumberMessage = 'Must be > 0';
        const legalPercentMessage = 'Must be greater than 0 and up to 100%';

        const validationRules = [
            {
                id: `${analysisId}-name`,
                rules: [
                    { test: value => !!value, message: compulsoryMessage },
                    {
                        test: value => {
                            if (!value) return true; // Handled by the compulsory rule
                            const parts = value.split('-');
                            return parts.length >= 3 && !!parts[0] && !!parts[1] && !!parts[2];
                        },
                        message: 'Name must follow the format: Entity-Function-Year-Suffix'
                    }
                ]
            },
            {
                id: `${analysisId}-entity`,
                rules: [{ test: value => !!value, message: compulsoryMessage }]
            },
            {
                id: `${analysisId}-function`,
                rules: [{ test: value => !!value, message: compulsoryMessage }]
            },
            {
                id: `${analysisId}-currency`,
                rules: [
                    { test: value => !!value, message: compulsoryMessage },
                    {
                        test: value => {
                            if (!value) return true;
                            const validCurrencies = [
                                'AED', 'AFN', 'ALL', 'AMD', 'ANG', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN',
                                'BAM', 'BBD', 'BDT', 'BGN', 'BHD', 'BIF', 'BMD', 'BND', 'BOB', 'BOV', 'BRL', 'BSD', 'BTN', 'BWP', 'BYN', 'BZD',
                                'CAD', 'CDF', 'CHE', 'CHF', 'CHW', 'CLF', 'CLP', 'CNY', 'COP', 'COU', 'CRC', 'CUC', 'CUP', 'CVE', 'CZK',
                                'DJF', 'DKK', 'DOP', 'DZD',
                                'EGP', 'ERN', 'ETB', 'EUR',
                                'FJD', 'FKP',
                                'GBP', 'GEL', 'GHS', 'GIP', 'GMD', 'GNF', 'GTQ', 'GYD',
                                'HKD', 'HNL', 'HRK', 'HTG', 'HUF',
                                'IDR', 'ILS', 'INR', 'IQD', 'IRR', 'ISK',
                                'JMD', 'JOD', 'JPY',
                                'KES', 'KGS', 'KHR', 'KMF', 'KPW', 'KRW', 'KWD', 'KYD', 'KZT',
                                'LAK', 'LBP', 'LKR', 'LRD', 'LSL', 'LYD',
                                'MAD', 'MDL', 'MGA', 'MKD', 'MMK', 'MNT', 'MOP', 'MRU', 'MUR', 'MVR', 'MWK', 'MXN', 'MXV', 'MYR', 'MZN',
                                'NAD', 'NGN', 'NIO', 'NOK', 'NPR', 'NZD',
                                'OMR',
                                'PAB', 'PEN', 'PGK', 'PHP', 'PKR', 'PLN', 'PYG',
                                'QAR',
                                'RON', 'RSD', 'RUB', 'RWF',
                                'SAR', 'SBD', 'SCR', 'SDG', 'SEK', 'SGD', 'SHP', 'SLE', 'SLL', 'SOS', 'SRD', 'STN', 'SYP', 'SZL',
                                'THB', 'TJS', 'TMT', 'TND', 'TOP', 'TRY', 'TTD', 'TVD', 'TWD', 'TZS',
                                'UAH', 'UGX', 'USD', 'USN', 'UYI', 'UYU', 'UYW', 'UZS',
                                'VED', 'VES', 'VND', 'VUV',
                                'WST',
                                'XAG', 'XAU', 'XBA', 'XBB', 'XBC', 'XBD', 'XCD', 'XDR', 'XOF', 'XPD', 'XPF', 'XPT', 'XSU', 'XTS', 'XUA', 'XXX',
                                'YER',
                                'ZAR', 'ZMW', 'ZWL'
                            ];

                            const upperValue = value.toUpperCase().trim();
                            return /^[A-Z]{3}$/.test(upperValue) && validCurrencies.includes(upperValue);
                        },
                        message: 'Currency must follow ISO 4217 code standard'
                    },
                ]
            },
            {
                id: `${analysisId}-team-bonus`,
                rules: [
                    { test: value => !!value, message: compulsoryMessage },
                    { test: value => !value || !isNaN(parseFloat(value)), message: 'Must be a number' },
                    { test: value => !value || parseFloat(value) > 0, message: legalNumberMessage },
                ]
            },
            {
                id: `${analysisId}-growth-percent`,
                rules: [
                    { test: value => !!value, message: compulsoryMessage },
                    { test: value => !value || isPercentValid(value), message: legalPercentMessage }
                ]
            },
            {
                id: `${analysisId}-fixed-percent`,
                rules: [
                    {
                        test: value => {
                            const funcVal = $(`#${analysisId}-function`).val();
                            let isValid = true;
                            if (funcVal === 'SeniorManager') {
                                isValid = !!value;
                            }
                            return isValid;
                        },
                        message: compulsoryMessage
                    },
                    {
                        test: value => {
                            const funcVal = $(`#${analysisId}-function`).val();
                            let isValid = true;
                            if (funcVal === 'SeniorManager') {
                                isValid = !value || isPercentValid(value);
                            }
                            return isValid;
                        },
                        message: legalPercentMessage
                    }
                ]
            },
            {
                id: `${analysisId}-account-opening-upfront`,
                rules: [
                    { test: value => !!value, message: compulsoryMessage },
                    { test: value => !value || !isNaN(parseFloat(value)), message: 'Must be a number' },
                    { test: value => !value || parseFloat(value) > 0, message: legalNumberMessage }
                ]
            },
            {
                id: `${analysisId}-account-opening-percent`,
                rules: [
                    { test: value => !!value, message: compulsoryMessage },
                    { test: value => !value || isPercentValid(value), message: legalPercentMessage }
                ]
            },
            {
                id: `${analysisId}-account-opening-ceiling`,
                rules: [
                    { test: value => !!value, message: compulsoryMessage },
                    { test: value => !value || !isNaN(parseFloat(value)), message: 'Must be a number' },
                    { test: value => !value || parseFloat(value) > 0, message: legalNumberMessage }
                ]
            },
            {
                id: `${analysisId}-closing-year`,
                rules: [
                    { test: value => !!value, message: compulsoryMessage },
                    { test: value => !value || /^\d{4}$/.test(value), message: 'Must be a 4-digit year' }
                ]
            }
        ];
        return validationRules;
    }

    function validateFieldById(fieldId) {
        const validationRules = getValidationRules();
        const fieldConfig = validationRules.find(r => r.id === fieldId);
        if (fieldConfig) {
            return validateField(fieldConfig);
        }
        return false;
    }

    function initValidationRules() {
        const analysisId = $('#analysis-id').val();
        const form = $('#analysis-detail-form');
        const confirmButton = $(`#${analysisId}-confirm-button`);
        const moveConfirmButton = $(`#${analysisId}-move-confirm-button`);

        // Define validation rules for each field
        let validationRules = getValidationRules();

        // Set up event handlers for validation
        validationRules.forEach(field => {
            const element = $(`#${field.id}`);
            if (!element.length) return;

            let isSelect2 = element.hasClass('select2-hidden-accessible');
            if (isSelect2) {
                element.on('change', function () {
                    validateField(field);
                });
            } else {
                element.on('blur input', function () {
                    validateField(field);
                });
            }
        });

        // Validate on form submission
        form.on('submit', function (e) {
            const submitter = document.activeElement;

            if (submitter?.classList.contains('create-confirm') || submitter?.id === 'analysis-create-button') {
                if (!validateAllFields()) {
                    e.preventDefault();
                    idtVisibilityHelper.showToast('error', 'Please correct the errors in the form before submitting.');
                    return false;
                }

                let isConfirmModalShown = $('#create-analysis-confirm-modal').hasClass('in');
                if (!isConfirmModalShown) {
                    e.preventDefault();
                    showConfirmationModal(confirmButton[0], '#create-analysis-confirm-modal');
                    return false;
                }
            }
            else if (submitter?.classList.contains('move-confirm') || submitter?.id === 'analysis-move-button') {
                if (!validateToMovingFields()) {
                    e.preventDefault();
                    idtVisibilityHelper.showToast('error', 'Please correct the errors in the form before submitting.');
                    return false;
                }

                let isConfirmModalShown = $('#move-analysis-confirm-modal').hasClass('in');
                if (!isConfirmModalShown) {
                    e.preventDefault();
                    showConfirmationModal(moveConfirmButton[0], '#move-analysis-confirm-modal');
                    return false;
                }
                $('#is-moving').val(true);
                return true;
            } else {

                if (!validateAllFields()) {
                    e.preventDefault();
                    idtVisibilityHelper.showToast('error', 'Please correct the errors in the form before submitting.');
                    return false;
                }

                // check confirm modal is shown
                let isConfirmModalShown = $('#save-analysis-confirm-modal').hasClass('in');
                if (!isConfirmModalShown) {
                    e.preventDefault();
                    showConfirmationModal(confirmButton[0], '#save-analysis-confirm-modal');
                    return false;
                }
            }

            $('#is-moving').val(false);
            return true;
        });

        // Initial validation when form loads
        validateAllFields();
    }

    function initAcceptButton() {
        // Accept button click handler
        $('#analysesAcceptBtn').on('click', function (e) {
            e.preventDefault();

            $('#analysesAcceptBtn').tooltip('hide');

            const selectedAnalyseItems = Array.from(analysesSelectedItems.values()).filter(value => value['isChecked'] === true);
            
            if (selectedAnalyseItems.length === 0) {
                idtVisibilityHelper.showToast('warning', 'Please select at least one item to accept.');
                return;
            }
            $('#accept-commission-count').text(selectedAnalyseItems.length);
            $('#accept-commission-confirm-modal').modal('show');
        });

        // Use event delegation for modal button (attach immediately)
        $(document).off('click.acceptHandler', '#accept-commission-button');
        $(document).on('click.acceptHandler', '#accept-commission-button', function (e) {
            e.preventDefault();
            e.stopPropagation();
            $('#accept-commission-confirm-modal').modal('hide');

            executeAcceptAction();
        });
    }

    function initDeleteButton() {
        // Delete button click handler
        $('#analysesDeleteBtn').on('click', function (e) {
            e.preventDefault();

            $('#analysesDeleteBtn').tooltip('hide');

            const selectedAnalyseItems = Array.from(analysesSelectedItems.values()).filter(value => value['isChecked'] === true);
            
            if (selectedAnalyseItems.length === 0) {
                idtVisibilityHelper.showToast('warning', 'Please select at least one item to delete.');
                return;
            }

            const selectedAnalysisIds = Array.from(analysesSelectedItems.entries())
                .filter(([key, value]) => value['isChecked'] === true)
                .map(([key, value]) => key);

            // First step: Get the delete confirmation modal
            $.ajax({
                url: $(this).data('url') || '@Url.Action("DeleteProfile", "ObjectiveLetters")',
                type: 'GET',
                data: { ids: selectedAnalysisIds },
                traditional: true,
                beforeSend: function () {
                    idtVisibilityHelper.toggleSpinner('analysesDeleteBtn');
                },
                success: function (response) {
                    // Show the confirmation modal content
                    $('#delete-profile-modal-content').html(response);
                    $('#delete-profile-confirm-modal').modal('show');
                },
                error: function (xhr) {
                    let errorMessage = 'Failed to load delete confirmation.';
                    if (xhr.responseJSON && xhr.responseJSON.message) {
                        errorMessage = xhr.responseJSON.message;
                    }
                    idtVisibilityHelper.showToast('error', errorMessage);
                },
                complete: function () {
                    idtVisibilityHelper.toggleSpinner('analysesDeleteBtn');
                }
            });
        });
    }

    function highlightRowByInputValue(analysisId, isParent) {
        // Remove previous highlights
        document.querySelectorAll('#analyses-grid tr.analysis-row-highlight').forEach(function (row) {
            row.classList.remove('analysis-row-highlight');
        });

        if (!analysisId) return;
        const rowId = analysisId;

        if (String(isParent).toLowerCase() === "true") {
            const row = document.querySelector(`#analyses-grid button[id='analysis-row-${rowId}']`)?.closest('tr');
            if (row) {
                row.classList.add('analysis-row-highlight');
            }
        } else {
            const detectedSubtable = document.querySelectorAll(`button[id='analysis-sub-row-${rowId}']`);
            if (detectedSubtable) {
                detectedSubtable.forEach(function (subButton) {
                    const subRow = subButton.closest('tr');
                    if (subRow) {
                        subRow.classList.add('analysis-row-highlight');
                    }

                    const closestMainRow = subButton.closest('.details-row')?.closest('tr')?.previousElementSibling ?? subButton.closest('.main-row');
                    if (closestMainRow) {
                        //closestMainRow.classList.add('analysis-row-highlight');
                        const toggleButton = closestMainRow.querySelector('.toggle-subtable');
                        if (toggleButton && !toggleButton.classList.contains('rotated')) {
                            toggleSubtable(toggleButton);
                        }
                    }
                });
            }
        }
    }

    function formatNumber() {
        initAutoNumeric('.an-amount', anAmountObjects, amountOptions);
        initAutoNumeric('.an-percent', anPctObjects, pctOption);
        initAutoNumeric('.an-year', anYearObjects, yearOption);
    }

    function initAutoNumeric(className, anContainer, anOptions) {
        const anInputs = $(className);
        for (const element of anInputs) {
            const isSelect2 = $(element).hasClass('select2-hidden-accessible');
            if (isSelect2) continue; //skip select2 elements
            anContainer.push(new AutoNumeric(element, anOptions));
        }
    }

    function initOrphanRow() {
        const orphanRow = document.querySelector('#orphan-row');
        if (!orphanRow) return;
        const tr = orphanRow.closest('tr');
        tr.classList.add('orphan-row');
        const tds = Array.from(tr.querySelectorAll('td.merge-able'));
        const length = tds.length;
        if (tds.length === 0) return;
        tds.forEach(td => td.remove());

        const newTd = document.createElement('td');
        newTd.setAttribute('colspan', length);
        const numOfOrphans = parseInt(orphanRow.dataset.orphanCount) || 0;
        newTd.textContent = `Orphan commission (${numOfOrphans})`;
        newTd.classList.add('orphan-cell');
        tr.appendChild(newTd);
        const hiddenTd = document.createElement('td');
        hiddenTd.style.display = 'none';
        tr.appendChild(hiddenTd); // Add an extra empty td for the details icon column
    }

    function showConfirmationModal(element, modalElement) {
        const analysisId = $(element).data('analysisId');
        const isOrphan = String($(element).data('isOrphan')).toLowerCase() == "true";
        const saveNumber = $('#analysis-save-number');
        if (saveNumber.length && analysisId) {
            let others = $(`#${analysisId}-others-analysis-id`).val();
            saveNumber.text(isOrphan ? 1 : others.length);
        }
        const targetName = $(`#${analysisId}-name`).val();
        $('#analysis-target-profile-header').text(targetName);
        $('#analysis-target-profile-body').text(targetName);
        $(modalElement).modal('show');
    }

    function onProfileChange(element) {
        const elementId = element.id;
        const elementValue = element.value;
        const analysisId = $('#analysis-id').val();
        const nameId = `${analysisId}-name`;
        const entityId = `${analysisId}-entity`;
        const functionId = `${analysisId}-function`;
        const closingYearId = `${analysisId}-closing-year`;
        const suffixId = `${analysisId}-suffix`;

        const isParent = $('#is-parent').val();
        if (String(isParent).toLowerCase() != "true") {
            $('#move-container').removeClass('hidden');
        }
        let oldName = $(`#${nameId}`).val();
        let oldEntity = oldName.split('-')[0]?.trim() ?? '';
        let oldFunction = oldName.split('-')[1]?.trim() ?? '';
        let oldClosingYear = oldName.split('-')[2]?.trim() ?? '';
        let oldSuffix = oldName.split('-')[3]?.trim() ?? '';

        function toAlias(value) {
            switch (value) {
                case 'Manager': return 'M';
                case 'SeniorManager': return 'SM';
                case 'ExperiencedManager': return 'EM';
            }
            return value;
        }

        function fromAlias(value) {
            if (typeof value !== 'string') return value;
            switch (value.toUpperCase()) {
                case 'M': return 'Manager';
                case 'SM': return 'SeniorManager';
                case 'EM': return 'ExperiencedManager';
            }
            return value;
        }

        function appendSuffix(value, suffix) {
            if (!suffix) return value;
            return `${value}-${suffix}`;
        }

        if (elementId === nameId) {
            $(`#${entityId}`).val(elementValue.split('-')[0]?.trim());
            $(`#${functionId}`).val(fromAlias(elementValue.split('-')[1]?.trim()));
            $(`#${functionId}`).trigger('change');
            let closingYear = parseInt(elementValue.split('-')[2]?.trim());
            AutoNumeric.getAutoNumericElement(document.getElementById(closingYearId)).set(closingYear);
            validateFieldById(entityId);
            validateFieldById(functionId);
            validateFieldById(closingYearId);

            $(`#${suffixId}`).val(elementValue.split('-')[3]?.trim());
        }
        else if (elementId === entityId) {
            $(`#${nameId}`).val(appendSuffix(`${elementValue}-${oldFunction}-${oldClosingYear}`, oldSuffix));
            validateFieldById(nameId);
        }
        else if (elementId === functionId) {
            $(`#${nameId}`).val(appendSuffix(`${oldEntity}-${toAlias(elementValue)}-${oldClosingYear}`, oldSuffix));
            validateFieldById(nameId);
        }
        else if (elementId === closingYearId) {
            $(`#${nameId}`).val(appendSuffix(`${oldEntity}-${oldFunction}-${elementValue}`, oldSuffix));
            validateFieldById(nameId);
        }
    }

    function onEmployeeNameChange(analysisId, objectiveLetterId, url, element) {
        const employeeId = element.value;

        if (!validateEmployeeName(element)) {
            return;
        }

        $.post({
            url: url,
            data: { analysisId: analysisId, objectiveLetterId: objectiveLetterId, employeeId: employeeId }
        })
            .done(function (response) {
                if (!response || !response.status) { return; }
                idtVisibilityHelper.showToast(response.status, response.message);
                reloadTable();
                if (response.data && response.data.analysisId) {
                    var currentDetailId = $('#analysis-id').val();
                    if (String(currentDetailId) === String(analysisId)) {
                        renderAnalysisDetail({
                            dataset: {
                                url: document.querySelector('.analysis-detail-button')?.dataset.url,
                                analysisId: response.data.analysisId,
                                isParent: $('#is-parent').val(),
                                objectiveLetterId: objectiveLetterId
                            }
                        });
                    }
                }
            })
            .fail(function (xhr, status, error) {
                let errorMessage = 'Failed to update employee name.';
                if (xhr.responseJSON && xhr.responseJSON.message) {
                    errorMessage = xhr.responseJSON.message;
                }
                idtVisibilityHelper.showToast('error', errorMessage);
            });
    }

    function validateEmployeeName(element) {
        if (!element) return true;
        const employeeElement = $(element);
        let isSelect2 = employeeElement.hasClass('select2-hidden-accessible');
        let value = isSelect2 ? employeeElement.select2('val') : employeeElement.val();

        let errorContainer;
        const valueGroup = employeeElement.closest('.field-group');
        errorContainer = valueGroup.find('> .field-error');
        if (!errorContainer.length) {
            errorContainer = $('<div class="field-error"></div>');
            valueGroup.prepend(errorContainer);
        }

        function buildTooltip(message) {
            return `<span data-toggle="tooltip" data-placement="top" title data-original-title="${message}"><i class="fa fa-exclamation-circle" aria-hidden="true"></i></span>`;
        }

        const validationRules = [
            {
                test: (value) => {
                    return !!value;
                },
                message: 'This field is compulsory'
            },
            {
                test: (value) => {
                    return !value || !isNaN(parseInt(value));
                },
                message: 'This field is compulsory'
            },
            {
                test: (value) => {
                    return !value || parseInt(value) > 0;
                },
                message: 'This field is compulsory'
            }
        ];

        for (const rule of validationRules) {
            if (!rule.test(value)) {
                employeeElement.addClass('input-error');
                errorContainer.html(buildTooltip(rule.message));
                MAF.Tooltip.loadAll(errorContainer);
                return false;
            }
        }

        employeeElement.removeClass('input-error');
        errorContainer.html('');

        return true;
    }

    function initCreateProfileManualButton() {
        $('#analysesCreateBtn').on('click', function (e) {
            e.preventDefault();
            let container = 'analysis-detail';
            const detailContainer = document.getElementById(container);
            idtVisibilityHelper.hideElement('empty-analysis-detail');
            idtVisibilityHelper.toggleSpinner(container);
            $.get($(this).data('url'))
                .done(function (response) {
                    if (response != null) {
                        // Clear all current action on table
                        analysesSelectedItems.clear();
                        reloadTable(); 

                        // Render detail
                        detailContainer.innerHTML = response;
                        MAF.Select2.loadAll(detailContainer);
                        initValidationRules();
                        formatNumber();
                    }
                })
                .error(function (xhr, status, error) {
                    detailContainer.innerHTML = `<div class="alert alert-danger" role="alert">${error}</div>`;
                })
                .always(function () {
                    idtVisibilityHelper.toggleSpinner(container);
                });
        });
    }

    function onDeleteProfileSuccess(response) {
        idtVisibilityHelper.showToast('success', 'Deleted successfully');
        reloadTable();
        analysesSelectedItems.clear();
        validateDeleteButton();
        $('#delete-profile-confirm-modal').modal('hide');
    }

    function onDeleteCommissionSuccess(response) {
        idtVisibilityHelper.showToast('success', 'Deleted successfully');
        reloadTable();
        // Clear the analysis detail panel
        const detailContainer = document.getElementById('analysis-detail');
        if (detailContainer) {
            detailContainer.innerHTML = '';
        }
        idtVisibilityHelper.showElement('empty-analysis-detail');
        $('#delete-commission-confirm-modal').modal('hide');
    }

    function initRefreshSnapshotButton() {
        var refreshBtn = $('#refresh-snapshot-button');
        refreshBtn.on('click', function (e) {
            e.preventDefault();
            refreshBtn.tooltip('hide');

            if (isSnapshotRunning) {
                checkSnapshotStatus();
            } else {
                $('#refresh-snapshot-confirm-modal').modal('show');
            }
        });

        $(document).off('click.refreshSnapshotConfirm', '#refresh-snapshot-confirm-button');
        $(document).on('click.refreshSnapshotConfirm', '#refresh-snapshot-confirm-button', function (e) {
            e.preventDefault();
            $('#refresh-snapshot-confirm-modal').modal('hide');
            triggerSnapshotRefresh();
        });
    }

    function triggerSnapshotRefresh() {
        var refreshBtn = $('#refresh-snapshot-button');
        var refreshUrl = refreshBtn.data('refresh-url');
        if (!refreshUrl) return;

        $.post({
            url: refreshUrl,
            beforeSend: function () {
                idtVisibilityHelper.toggleSpinner('refresh-snapshot-button');
                refreshBtn.prop('disabled', true);
            }
        })
            .done(function (response) {
                if (!response || !response.status) return;

                if (response.status === 'error') {
                    idtVisibilityHelper.showToast('error', response.message);
                }

                if (response.status === 'success') {
                    setSnapshotRunning(true);
                    updateSnapshotStatusText(runningStatusText);
                }
            })
            .fail(function (xhr) {
                var errorMessage = 'Failed to trigger snapshot refresh.';
                if (xhr.responseJSON && xhr.responseJSON.message) {
                    errorMessage = xhr.responseJSON.message;
                }
                idtVisibilityHelper.showToast('error', errorMessage);
            })
            .always(function () {
                idtVisibilityHelper.toggleSpinner('refresh-snapshot-button');
                refreshBtn.prop('disabled', false);
            });
    }

    function fetchSnapshotStatus() {
        var refreshBtn = $('#refresh-snapshot-button');
        var statusUrl = refreshBtn.data('status-url');
        if (!statusUrl) return;

        $.get(statusUrl)
            .done(function (response) {
                if (!response) return;

                if (response.status === 'Running' || response.status === 'ForceRun') {
                    setSnapshotRunning(true);
                    updateSnapshotStatusText(runningStatusText);
                } else if (response.lastRun) {
                    updateSnapshotStatusText('Last update: ' + response.lastRun);
                } else {
                    updateSnapshotStatusText('Last update: N/A');
                }
            })
            .fail(function () {
                updateSnapshotStatusText('Last update: unavailable');
            });
    }

    function checkSnapshotStatus() {
        var refreshBtn = $('#refresh-snapshot-button');
        var statusUrl = refreshBtn.data('status-url');
        if (!statusUrl) return;

        idtVisibilityHelper.toggleSpinner('refresh-snapshot-button');
        refreshBtn.prop('disabled', true);

        $.get(statusUrl)
            .done(function (response) {
                if (!response) return;

                if (response.status === 'Success') {
                    updateSnapshotStatusText('Last update: ' + (response.lastRun || 'N/A'));
                    setSnapshotRunning(false);
                    reloadTable();
                } else if (response.status === 'Failed') {
                    updateSnapshotStatusText('Status: Failed - ' + (response.message || 'Unknown error'));
                    setSnapshotRunning(false);
                    reloadTable();
                } else {
                    updateSnapshotStatusText(runningStatusText);
                }
            })
            .fail(function () {
                idtVisibilityHelper.showToast('error', 'Failed to fetch snapshot status.');
            })
            .always(function () {
                idtVisibilityHelper.toggleSpinner('refresh-snapshot-button');
                refreshBtn.prop('disabled', false);
            });
    }

    function setSnapshotRunning(running) {
        isSnapshotRunning = running;
        var refreshBtn = $('#refresh-snapshot-button');
        if (running) {
            refreshBtn.attr('data-original-title', 'Click to check status');
        } else {
            refreshBtn.attr('data-original-title', 'Click to refresh snapshot');
        }
    }

    function updateSnapshotStatusText(text) {
        $('#snapshot-last-update-text').text(text);
    }

    function initExportAnalysisComparisonButton() {
        $('#exportAnalysisComparisonBtn').on('click', function (e) {
            e.preventDefault();
            const $btn = $(this);
            const url = $btn.data('url');
            if (!url) return;

            $.ajax({
                url: url,
                type: 'GET',
                xhrFields: {
                    responseType: 'blob'
                },
                beforeSend: function () {
                    idtVisibilityHelper.toggleSpinner('exportAnalysisComparisonBtn');
                },
                success: function (response, status, xhr) {
                    const blob = new Blob([response], { type: xhr.getResponseHeader('Content-Type') });
                    const link = document.createElement('a');
                    link.href = window.URL.createObjectURL(blob);
                    const contentDisposition = xhr.getResponseHeader('Content-Disposition');
                    link.download = contentDisposition
                        ? contentDisposition.split('filename=')[1].replace(/['"]/g, '').trim()
                        : 'OL_AnalysisComparison.xlsx';
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                    window.URL.revokeObjectURL(link.href);
                },
                error: function (xhr) {
                    let errorMessage = 'Failed to export analysis comparison.';
                    if (xhr.responseJSON && xhr.responseJSON.message) {
                        errorMessage = xhr.responseJSON.message;
                    }
                    idtVisibilityHelper.showToast('error', errorMessage);
                },
                complete: function () {
                    idtVisibilityHelper.toggleSpinner('exportAnalysisComparisonBtn');
                }
            });
        });
    }

    function initDeleteCommissionButtons() {
        // Handle individual delete analysis buttons (if they exist in the UI)
        $(document).on('click', '.delete-commission-btn', function (e) {
            e.preventDefault();
            
            const objectiveLetterId = $(this).data('objective-letter-id');
            if (!objectiveLetterId) {
                idtVisibilityHelper.showToast('error', 'ObjectiveLetterId not found.');
                return;
            }

            // Load the delete confirmation modal
            $.ajax({
                url: $(this).data('url') || '@Url.Action("DeleteCommission", "ObjectiveLetters")',
                type: 'GET',
                data: { objectiveLetterId: objectiveLetterId },
                beforeSend: function () {
                    idtVisibilityHelper.toggleSpinner('deleteCommissionBtn');
                },
                success: function (response) {
                    // Show the confirmation modal content
                    $('#delete-commission-modal-content').html(response);
                    $('#delete-commission-confirm-modal').modal('show');
                },
                error: function (xhr) {
                    let errorMessage = 'Failed to load delete confirmation.';
                    if (xhr.responseJSON && xhr.responseJSON.message) {
                        errorMessage = xhr.responseJSON.message;
                    }
                    idtVisibilityHelper.showToast('error', errorMessage);
                },
                complete: function () {
                    idtVisibilityHelper.toggleSpinner('deleteCommissionBtn');
                }
            });
        });
    }

    function initExtractButton() {
        $('#analysesExtractBtn').on('click', function (e) {
            e.preventDefault();
            
            $('#analysesExtractBtn').tooltip('hide');
            
            try {
                // Show loading spinner
                $('#analysesExtractBtn').addClass('hidden');
                $('#analysesExtractBtn-spinner').removeClass('hidden');
                
                // Get current filter values from the form
                const closingYears = $('#analyses-filter-closingyears').val() || [];
                const entities = $('#analyses-filter-entities').val() || [];
                const managers = $('#analyses-filter-managers').val() || [];
                const statuses = $('#analyses-filter-statuses').val() || [];
                const fileNames = $('#analyses-filter-filenames').val() || [];
                
                // Get the export URL from the button's data-url attribute
                const exportUrl = $(this).data('url');
                const params = new URLSearchParams();
                
                // Add filter parameters if they have values
                closingYears.forEach(year => params.append('closingYears', year));
                entities.forEach(entity => params.append('entities', entity));
                managers.forEach(manager => params.append('managers', manager));
                statuses.forEach(status => params.append('statuses', status));
                fileNames.forEach(fileName => params.append('fileNames', fileName));
                
                const fullUrl = `${exportUrl}?${params.toString()}`;
                
                // Create a temporary link and trigger download
                const link = document.createElement('a');
                link.href = fullUrl;
                link.download = ''; // Let the server specify the filename
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                // Show success message
                idtVisibilityHelper.showToast('success', 'Excel export started. File will download shortly.');
                
            } catch (error) {
                console.error('Export error:', error);
                idtVisibilityHelper.showToast('error', 'Failed to export data: ' + error.message);
            } finally {
                // Hide loading spinner
                setTimeout(function() {
                    $('#analysesExtractBtn').removeClass('hidden');
                    $('#analysesExtractBtn-spinner').addClass('hidden');
                }, 1000);
            }
        });
    }
})();

let AnalysesGrid = (function () {
    const grid = new MvcGrid($(`#analyses-grid`)[0]);
    return {
        reload: reload
    };

    function reload() {
        grid.requestType = 'get';

        grid.query.delete('closingYears');
        grid.query.delete('entities');
        grid.query.delete('managers');
        grid.query.delete('statuses');
        grid.query.delete('fileNames');

        let closingYears = $(`#analyses-filter-closingyears`).val();
        if (closingYears) {
            closingYears.forEach(function (closingYear) {
                grid.query.append('closingYears', closingYear);
            });
        }

        let entities = $(`#analyses-filter-entities`).val();
        if (entities) {
            entities.forEach(function (entity) {
                grid.query.append('entities', entity);
            });
        }

        let managers = $(`#analyses-filter-managers`).val();
        if (managers) {
            managers.forEach(function (manager) {
                grid.query.append('managers', manager);
            });
        }

        let statuses = $(`#analyses-filter-statuses`).val();
        if (statuses) {
            statuses.forEach(function (status) {
                grid.query.append('statuses', status);
            });
        }

        let fileNames = $(`#analyses-filter-filenames`).val();
        if (fileNames) {
            fileNames.forEach(function (name) {
                grid.query.append('fileNames', name);
            });
        }

        grid.reload();
    }
});
