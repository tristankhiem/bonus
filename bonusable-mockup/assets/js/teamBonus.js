const teamBonusPage = (function () {
    return {
        init: init,
        onChangeFilter: onChangeFilter,
        toggleEditMode: toggleEditMode,
        onChangeInput: onChangeInput,
        onImportSubmit: onImportSubmit,
        handleFormSubmit: handleFormSubmit,
        onSaveBegin: onSaveBegin,
        saveResponseHandler: saveResponseHandler,
        handleExtractTeambonus: handleExtractTeambonus
    };

    function init() {
        onChangeFilter();
        keepUrl();
    }

    function keepUrl() {
        var currentUrl = window.location.href.replace('ImportAsync', '');
        history.pushState({}, '', currentUrl);
    }

    function onChangeFilter(page) {
        let currentPage = page ?? 1;
        idtVisibilityHelper.toggleSpinner('team-bonus-list');
        const url = $('#team-bonus-list').data('url');

        let params = bindParams(currentPage);

        $.ajax({
            url: url,
            type: "get",
            data: params,
            success: function (response) {
                $('#team-bonus-list').html(response);
                generatePagination(page);

                MAF.Select2.loadAll('.edit-mode');
                $('[data-toggle="tooltip"]').tooltip();
                let dataTargetValues = $('.edit-mode').map(function () {
                    return $(this).data('target');
                }).get();
                $.each(dataTargetValues, function (index, value) {
                    loadAllSelect2ExcludeEmployees(value);
                    loadAllSelect2ValidationStatus(value);
                });

                idtVisibilityHelper.toggleSpinner('team-bonus-list');
            },
            error: function (xhr) {
                idtVisibilityHelper.toggleSpinner('team-bonus-list');
            }
        });
    }

    function toggleEditMode(profileId) {
        $(".edit-mode").addClass('hidden');
        $(".view-mode").removeClass('hidden');

        $(`#viewMode-profile-${profileId}`).addClass('hidden');
        $(`#editMode-profile-${profileId}`).removeClass('hidden');
    }

    function onChangeInput(profileId, e) {
        let value = $(e).val();
        const suffix = $(e).attr("name").split(".").pop();
        const view = $(`#viewMode-profile-${profileId}-${suffix}`);

        if ($(e).attr('id').includes('validationStatus')) {
            let div = getEnumDisplay(value);
            view.html(div);
            return;
        }
        if ($(e).attr('id').includes('comment')) {
            let value = $(e).val();
            let div = `<div class="btn btn-primary btn-xs" data-toggle="tooltip" data-placement="top" title="${value}"><i class="fa fa-comment"></i></div>`
            view.html(div);
            return;
        }
        if ($(e).attr('id').includes('excludeEmployees')) {
            let div = "";
            $(e).select2('data').forEach(e => {
                let url = view.data('url');
                url += `&managerId=${e.id}`;
                div += `<div><a class="pointer" href='${url}' target="_blank">${e.text}</a></div>`
            });
            view.html(div);
            return;
        }

        value = value.replace(/\n/g, "<br />");
        view.html(value);
    }

    function onImportSubmit(formId, spinnerPrefix) {
        if ($(`#${formId}`).valid()) {
            idtVisibilityHelper.toggleSpinner(spinnerPrefix);
        }
    }

    function handleFormSubmit(formId) {
        if ($(`#${formId}`).valid()) {
            $(`#${formId}`).submit();
        }
    }

    function onSaveBegin(spinnerPrefix, overlayPrefix) {
        idtVisibilityHelper.toggleSpinner(spinnerPrefix);
        idtVisibilityHelper.toggleSpinner(overlayPrefix);
    }

    function saveResponseHandler(response, spinnerPrefix, overlayPrefix) {
        if (response.responseJSON == null || response.responseJSON.status == null) {
            idtVisibilityHelper.toggleSpinner(spinnerPrefix);
            idtVisibilityHelper.toggleSpinner(overlayPrefix);
            return;
        }

        if (response.responseJSON.status === 'error') {
            idtVisibilityHelper.toggleSpinner(spinnerPrefix);
            idtVisibilityHelper.toggleSpinner(overlayPrefix);
            $('#errorModal').html(response.responseJSON.message);
            let jsonErrors = JSON.parse(response.responseJSON.message);
            let errorMessage = "";
            $.each(jsonErrors, function (key, value) {
                errorMessage += value + "<br/>";
            });
            MAF.Utils.showError(errorMessage);
        }
        if (response.responseJSON.status === 'success' && response.responseJSON.status !== '') {
            let currentPage = $('#team-bonus-paper .active').text();
            onChangeFilter(currentPage);
            idtVisibilityHelper.toggleSpinner(spinnerPrefix);
        }
    }

    function handleExtractTeambonus() {
      const url = $('#extract-teambonus').data('url');
      let years = $('#ClosingYears').select2('data')
        .filter(e => e.id != null && e.id !== '')
        .map(e => e.text);
      let a = document.createElement('a');
      a.style.display = 'none';
      a.href = `${url}?${$.param({ closingYear: years }, true) }`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }

    // private functions
    function bindParams(page) {
        const validationStatus = $('#ValidationStatus').select2('data')
            .filter(e => e.id != null && e.id !== '')
            .map(e => e.id);

        const profileNames = $('#ProfileNames').select2('data')
            .filter(e => e.id != null && e.id !== '')
            .map(e => e.text);

        const closingYear = $('#ClosingYears').select2('data')
            .filter(e => e.id != null && e.id !== '')
            .map(e => e.text);

        let filterParams = {
            page: page,
            closingYear: closingYear,
            validationStatus: validationStatus,
            profileNames: profileNames
        };
        let params = $.param(filterParams, true);
        return params;
    }

    function getEnumDisplay(validationStatus) {
        switch (validationStatus) {
            case "1":
                return "<div class=\"team-bonus-validation-status team-bonus-pending\">Pending</div>";
            case "2":
                return "<div class=\"team-bonus-validation-status team-bonus-validated\">Reached</div>";
            case "3":
                return "<div class=\"team-bonus-validation-status team-bonus-not-validated\">Not Reached</div>";
            default:
                return '';
        }
    }

    function generatePagination(page) {
        const itemsPerPage = 3;
        let currentPage = page ?? 1;
        const totalPages = $('#team-bonus-page-count').val();

        const container = $('#team-bonus-paper');
        container.empty(); // Clear previous content

        // "«" button (Move to start)
        container.append(createButton('«', 1, false, currentPage == 1));

        // "‹" button (Move back)
        container.append(createButton('‹', currentPage > 1 ? currentPage - 1 : 1, false, currentPage == 1));

        const startPage = Math.max(1, currentPage - Math.floor(itemsPerPage / 2));
        const endPage = Math.min(totalPages, startPage + itemsPerPage - 1);

        for (let i = startPage; i <= endPage; i++) {
            container.append(createButton(i.toString(), i, i == currentPage));
        }

        // "›" button (Move forward)
        container.append(createButton('›', currentPage < totalPages ? currentPage + 1 : totalPages, false, currentPage == totalPages));

        // "»" button (Move to end)
        container.append(createButton('»', totalPages, false, currentPage == totalPages));
    }

    function createButton(text, pageNumber, isActive = false, isDisable = false) {
        const button = $('<button type="button">').text(text);

        if (isActive) {
            button.addClass('active');
        }

        if (isDisable) {
            button.addClass('disabled');
            button.prop('disabled', true);
        }

        button.on('click', () => onChangeFilter(pageNumber));

        return button;
    }

    function loadAllSelect2ExcludeEmployees(profileId) {
        const select2Data = [];
        const anchors = $(`#viewMode-profile-${profileId}-excludeEmployees`).find('a');
        anchors.each(function () {
            let text = $(this).text();
            let id = $(this).attr('href').match(/managerId=(\d+)/)[1];
            select2Data.push({
                id: id,
                text: text
            });
        });
        if (select2Data.length > 0) {
            const select2Dropdown = $(`#editMode-profile-${profileId}-excludeEmployees select`);
            //select2Dropdown.empty(); // For replace all options
            select2Data.forEach(function (option) {
                const newOption = new Option(option.text, option.id, false, true);
                select2Dropdown.append(newOption);
            });
            select2Dropdown.trigger("change");
        }
    }

    function loadAllSelect2ValidationStatus(profileId) {
        const select2Selection = $(`#editMode-profile-${profileId}-validationStatus .select2-selection`);
        select2Selection.css({'padding-top': '8px'});
    }

})();



