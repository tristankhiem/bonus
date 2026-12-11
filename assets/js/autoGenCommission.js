const autoGenCommission = (function () {
    let changedData = new Map();
    let pendingAction = null;
    let pendingSelectedItems = new Map();
    let archiveSelectedItems = new Map();

    return {
        init: init,
        reloadCommissions: reloadCommissions,
        changedData: changedData,
        savePending: savePending,
        showHistory: showHistory,
        processFrezzePanel: processFrezzePanel,
        pendingSelectedItems: pendingSelectedItems,
        archiveSelectedItems: archiveSelectedItems,
        getSelectedCommission: getSelectedCommission,
        removeChangedDataById: removeChangedDataById,
        appendSelectedCommissionToTable: appendSelectedCommissionToTable
    };

    function init() {
        loadCommissions('pending');
        //loadCommissions('archive');
        processFrezzePanel();
    }

    function processFrezzePanel() {
        const freezePanels = document.querySelectorAll('.freeze-panel');
        freezePanels.forEach(function (element) {
            window.addEventListener('scroll', () => {
                if (window.scrollY === 0) {
                    element.style.top = "";
                } else {
                    element.style.top = "52px";
                }
            });
        });
    }

    function initSelectAll(tableId) {
        const selectAllCheckBox = $(`#${tableId}-select-all`);
        const allCheckBoxes = document.querySelectorAll(`.${tableId}-selection`);
        const selectedCount = $(`#${tableId}-selected-count`);
        let selectedItems = tableId === 'pending' ? pendingSelectedItems : archiveSelectedItems;
        countSelectedItems(selectedCount, selectedItems);
        selectAllCheckBox.on('change', function () {
            let checkBoxsCurrentPage = document.querySelectorAll(`.${tableId}-selection`);
            checkBoxsCurrentPage.forEach(function (element) {
                element.checked = selectAllCheckBox.prop('checked');
                setSelectedItem(element, tableId);
                showHideButton(tableId);
            });
            countSelectedItems(selectedCount, selectedItems);
        });
        allCheckBoxes.forEach(function (element) {
            element.addEventListener('change', function () {
                setSelectedItem(element, tableId);
                let isAllChecked = allCheckBoxes.length === document.querySelectorAll(`.${tableId}-selection:checked`).length && allCheckBoxes.length > 0;
                selectAllCheckBox.prop('checked', isAllChecked);
                countSelectedItems(selectedCount, selectedItems);
                showHideButton(tableId);
            });
        });
    }

    function countSelectedItems(selectedCount, selectedItems) {
        let count = Array.from(selectedItems.values()).filter(value => value['isChecked'] === true).length;
        selectedCount.text(count);
    }

    function getSelectedCommission(tableId) {
        let selectedItems = tableId === 'pending' ? pendingSelectedItems : archiveSelectedItems;
        return Array.from(selectedItems.entries())

            .filter(([key, value]) => value['isChecked'] === true)
            .map(([key, value]) => parseInt(key));
    }

    function appendSelectedCommissionToTable(tableId, ids, deleteOnly, statusAppend) {
        const targetMap = tableId === 'pending' ? pendingSelectedItems : archiveSelectedItems;
        const otherMap = tableId === 'pending' ? archiveSelectedItems : pendingSelectedItems;

        ids.forEach(id => {
            let idString = id.toString();

            if (!deleteOnly) {
                let item = otherMap.get(idString);
                //validate ol and profile

                if (statusAppend) {
                    item = { ...item, status: statusAppend };
                }
                targetMap.set(idString, item);
            }
            otherMap.delete(idString);
        });
        bindData('pending');
        showHideButton('pending');
        bindData('archive');
        showHideButton('archive');
    }

    function showHideButton(tableId) {
        if (tableId === 'pending') {
            autoGenReject.enableRejectBtn();
            autoGenAccept.showHideAcceptBtn();
        } else {
            autoGenReopen.enableReopenBtn();
        }
    }

    function setSelectedItem(element, tableId) {
        const profileSelect = $(element).closest('tr').find(`.${tableId}-profile`);
        const olSelect = $(element).closest('tr').find(`.${tableId}-objectiveLetterDocument`);
        let isInValidProfile = isInValidSelect(profileSelect);
        let isInValidOl = isInValidSelect(olSelect);
        if (tableId === 'pending') {
            pendingSelectedItems.set(element.value, {
                isChecked: element.checked,
                isInValidProfile: isInValidProfile,
                isInValidOl: isInValidOl
            });
        } else {
            let status = $(element).closest('tr').find(`.${tableId}-status`).text();
            archiveSelectedItems.set(element.value, {
                isChecked: element.checked,
                isInValidProfile: isInValidProfile,
                isInValidOl: isInValidOl,
                status: status
            });
        }
    }

    function isInValidSelect(select) {
        if (select.is('span')) {
            return !select.length || select.text() === "";
        }
        else {
            return !select.length || select.val() === null;
        }
    }

    function loadCommissions(tableId) {
        IdtGrid(tableId).init();
        const container = document.getElementById(`${tableId}-gridContainer`);
        container.addEventListener('reloadend', function (e) {
            MAF.Select2.loadAll($(`#${tableId}-gridContainer tbody tr`));
            if (tableId === 'pending') {
                initFormDataChanged(tableId);
                //applied changed data
            }
            initSelectAll(tableId);
            bindData(tableId);
            //Save changed data
            if (changedData.size) {

                changedData.forEach(function (value, key) {
                    let changedItem = $(`#${key}`);
                    changedItem.empty();
                    let newOption = new Option(value.text, value.value, true, true);
                    changedItem.append(newOption).trigger('change');
                });
            }
        });
    }

    function bindData(tableId) {
        let allCheckBoxes = document.querySelectorAll(`.${tableId}-selection`);
        let selectedItems = tableId === 'pending' ? pendingSelectedItems : archiveSelectedItems;
        allCheckBoxes.forEach(function (element) {
            let id = element.value;
            if (selectedItems.has(id)) {
                element.checked = selectedItems.get(id)['isChecked'];
            }
        });
        let selectAllCheckBox = $(`#${tableId}-select-all`);
        let isAllChecked = allCheckBoxes.length === document.querySelectorAll(`.${tableId}-selection:checked`).length && allCheckBoxes.length > 0;
        selectAllCheckBox.prop('checked', isAllChecked);
        countSelectedItems($(`#${tableId}-selected-count`), selectedItems);
    }

    function reloadCommissions(tableId) {
        const grid = new Grid(tableId);
        grid.reload();
        if (tableId === 'pending') {
            pendingSelectedItems.forEach((value, key) => {
                //set pending selected item
                validateOLAndProfileForPending(key);
            });
            showHideButton('pending');
        }
    }

    function initFormDataChanged(tableId) {
        let containerId = `#${tableId}-gridContainer`;
        $('input[type="text"],select', containerId).on('change', function () {
            storeChangedData(this);
            // if profile is changed, save the objective letter document to changed data and vice versa
            let $this = $(this);
            let id = $this.prop("id");
            let type = id.split('-')[0];
            let otherSelect = $this.closest('tr').find(type === 'Profile' ? '.pending-objectiveLetterDocument' : '.pending-profile');
            if (!isInValidSelect(otherSelect)) {
                storeChangedData(otherSelect[0]);
            }
        });
    }

    function removeChangedDataById(ids) {
        ids.forEach(function (id) {
            let profileId = `Profile-${id}`;
            let olId = `ObjectiveLetterDocument-${id}`;
            if (changedData.has(profileId)) {
                changedData.delete(profileId);
            }
            if (changedData.has(olId)) {
                changedData.delete(olId);
            }
        });
        if (!changedData.size) {
            $('#pendingSave').prop('disabled', true);
        }
    }

    function validateOLAndProfileForPending(id) {
        let selectedValue = pendingSelectedItems.get(id);
        if (selectedValue !== null && selectedValue !== undefined) {
            let profileId = `Profile-${id}`;
            let olId = `ObjectiveLetterDocument-${id}`;
            const profileSelect = $(`#${profileId}`).closest('tr').find(`.pending-profile`);
            const olSelect = $(`#${olId}`).closest('tr').find(`.pending-objectiveLetterDocument`);
            let isInValidProfile = isInValidSelect(profileSelect);
            let isInValidOl = isInValidSelect(olSelect);
            selectedValue.isInValidOl = isInValidOl;
            selectedValue.isInValidProfile = isInValidProfile;

            pendingSelectedItems.set(id, selectedValue);
        }
    }

    function storeChangedData(element) {
        let $this = $(element);
        let id = $this.prop("id");
        let selectedText = $(element).find("option:selected").text();
        if (!changedData.has(id)) {
            changedData.set(id, { originalValue: element.defaultValue, newValue: element.value, text: selectedText });
        } else {
            let data = changedData.get(id);
            if (data.originalValue === element.value)
                changedData.delete(id);
            else
                changedData.set(id, { originalValue: data.originalValue, newValue: element.value, text: selectedText });
        }
        if (changedData.size) {
            $('#pendingSave').prop('disabled', false);
        }

        //set pending selected item
        let selectedId = id.split('-')[1];
        validateOLAndProfileForPending(selectedId);
        showHideButton('pending');
        window.addEventListener('beforeunload', function (e) {
            if (changedData.size) {
                e.preventDefault();
                let confirmationMessage = 'You have unsaved changes. Are you sure you want to leave?';
                return confirmationMessage;
            }
        });

        $('#pendingAcceptBtn').on('click', function (e) {
            if (!changedData.size || $(this).attr('id') === 'pendingSave') {
                $('#unsavedConfirmModal').modal('hide');
            } else {

                pendingAction = $(this);
                e.preventDefault();

                let modalPopup = '#unsavedConfirmModal';
                if ($(this).attr('id') === 'pendingAcceptBtn') {
                    modalPopup = '#acceptedSavedConfirmModal';
                }
                $(modalPopup).modal('show');
            }

        });

        $('#leaveButton').on('click', function () {
            if (pendingAction) {
                changedData.clear();
                $('#pendingSave').prop('disabled', true);
                if (pendingAction.attr('onclick')) {
                    pendingAction.click();
                } else if (pendingAction.prop('href')) {
                    window.location.href = pendingAction.prop('href');
                }
                pendingAction = null;
            }
        });

        $('#saveAcceptedButton').on('click', function () {
            if (pendingAction) {
                $('#pendingSave').prop('disabled', true);
                if (pendingAction.attr('onclick')) {
                    savePending(this);
                    changedData.clear();
                    pendingAction.click();

                } else if (pendingAction.prop('href')) {
                    window.location.href = pendingAction.prop('href');
                }
                pendingAction = null;
            }
        });
    }

    function savePending(element) {
        if (!changedData.size) {
            idtVisibilityHelper.showToast('warning', 'No data to save');
            return;
        }

        const updateMap = new Map();
        changedData.forEach((value, key) => {
            const [type, id] = key.split('-');
            if (!updateMap.has(id)) {
                updateMap.set(id, { profileId: null, objectiveLetterDocumentId: null });
            }
            const entry = updateMap.get(id);
            if (type === "ObjectiveLetterDocument") {
                entry.objectiveLetterDocumentId = value.newValue ? parseInt(value.newValue) : null;
            } else if (type === "Profile") {
                entry.profileId = value.newValue ? parseInt(value.newValue) : null;
            }
            //set pending selected item
            validateOLAndProfileForPending(id);
        });
        const updates = Array.from(updateMap.entries()).map(([id, value]) => ({ id: parseInt(id), ...value }));
        const url = $(element).data("url");
        let elementId = $(element).attr('id');
        idtVisibilityHelper.toggleSpinner('pendingSave');
        $.ajax({
            url: url,
            type: 'PATCH',
            contentType: 'application/json',
            data: JSON.stringify(updates),
            success: function (response) {
                if (response.status === "error") {
                    idtVisibilityHelper.showToast('error', 'An issue occured while saving pending commissions');
                    return;
                }
                idtVisibilityHelper.showToast('success', `<strong>${updates.length}</strong> commission(s) are <strong>updated</strong> successfully`);
                changedData.clear();
                $('#pendingSave').prop('disabled', true);
                showHideButton('pending');

                if (elementId != 'saveAcceptedButton')
                    reloadCommissions('pending');
            },
            error: function (xhr) {
                idtVisibilityHelper.showToast('error', `${xhr.status} ${xhr.statusText}`);
            },
            complete: function () {
                idtVisibilityHelper.toggleSpinner('pendingSave');
                autoGenAccept.showHideAcceptBtn();
            }
        });
    }

    function showHistory(e) {
        let id = $(e).data('id');
        $(`#historyModal-${id}`).modal('show');
    }
})();

let Grid = (function (tableId) {
    const grid = new MvcGrid($(`#${tableId}-grid`)[0]);
    return {
        reload: reload
    };

    function reload() {
        grid.requestType = 'get';

        grid.query.delete('closingYear');
        grid.query.delete('managerId');
        grid.query.delete('entity');

        let closingYears = $(`#${tableId}-grid-closingYear`).val();
        if (closingYears) {
            closingYears.forEach(function (closingYear) {
                grid.query.append('closingYear', closingYear);
            });
        }

        let managerIds = $(`#${tableId}-grid-manager`).val();
        if (managerIds) {
            managerIds.forEach(function (managerId) {
                grid.query.append('managerId', managerId);
            });
        }

        let entityValues = $(`#${tableId}-grid-entity`).select2('data');
        if (entityValues) {
            entityValues.forEach(function (entityValue) {
                grid.query.append('entity', entityValue.text);
            });
        }

        grid.reload();
    }
});
/*global idtVisibilityHelper:false,idtHelper,toggleSpinner:false*/
const autoGenAccept = (function () {
    return {
        showDialog: showDialog,
        hideDialog: hideDialog,
        showHideAcceptBtn: showHideAcceptBtn,
        importFile: importFile,
        download: download
    };

    // Function to create and display the dialog   
    function showDialog(element) {
        // Prevent action when button is disabled
        if (element.disabled) {
            return;
        }

        // Prevent show dialog if unsaved dialog is showing
        if (autoGenCommission.changedData.size) {
            return;
        }
        
        let inValid = isInvalid();
        let contentText = 'Only commission with available OL file and New Profile will be accepted. Do you want to continue?';
        let commentText = 'Comment (optional) ';
        let selectedCommissions = autoGenCommission.getSelectedCommission('pending');
        let count = selectedCommissions.length;
        let sucessColor = '#A50050 ';
        let title = `Accept <span style="color: ${sucessColor};"> ${count}</span> commission(s)`;
        let warningColor = '#E68619';
        if (inValid) {
            title = 'NO OL / Profile found';
            
        }
        else if (isInvalidOl())
        {
            title = 'NO OL file found';
        }
        else if (isInvalidProfile())
        {
            title = 'NO Profile found';
        }
        if (inValid)
        {
            contentText = `<span style="color: ${warningColor};">${title}</span> in your selected commission(s). We can only process commissions with avaiable OL file and New profile`;
        }

        
        // Create the overlay
        const overlay = document.createElement('div');
        overlay.id = 'dialogOverlay';
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';        
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        overlay.style.zIndex = '1015';
        document.body.appendChild(overlay);

        // Add click event to overlay to hide the dialog
        overlay.onclick = function () {
            hideDialog();
        };

        // Create the dialog container
        const dialog = document.createElement('div');
        dialog.id = 'customDialog';
        dialog.style.position = 'fixed';
        dialog.style.top = '50%';
        dialog.style.left = '50%';
        dialog.style.transform = 'translate(-50%, -50%)';
        dialog.style.width = '800px';
        dialog.style.border = '1px solid #ccc';
        dialog.style.padding = '20px';
        dialog.style.backgroundColor = 'white';
        dialog.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.1)';
        dialog.style.zIndex = '1020';
        document.body.appendChild(dialog);

        // Stop click events on the dialog itself from closing the dialog
        dialog.onclick = function (event) {
            event.stopPropagation(); // Prevent click from bubbling to overlay
        };

        // Create the title element
        const header = document.createElement('div');
        header.className = 'modal-header';

        const dialogTitle = document.createElement('h4');
        dialogTitle.innerHTML = title;
        dialogTitle.className = 'modal-title';
        dialogTitle.style.textAlign = 'right';
        if (inValid)
        {
            dialogTitle.style.color = warningColor;
        }        
        header.appendChild(dialogTitle);
        dialog.appendChild(header);

        const body = document.createElement('div');
        body.className = 'modal-body';

        // Create the content element
        const dialogContent = document.createElement('p');
        dialogContent.innerHTML = contentText;
        dialogContent.style.fontWeight = 'bold'; // Make content bold
        body.appendChild(dialogContent);

        // Create the comment label with a collapse/expand icon
        const commentLabel = document.createElement('div');
        commentLabel.style.display = 'flex';
        commentLabel.style.alignItems = 'center';
        commentLabel.style.cursor = 'pointer';
        body.appendChild(commentLabel);

        // Create collapse/expand icon (starts as collapsed, chevron right)
        const collapseIconContainer = document.createElement('div');
        collapseIconContainer.style.display = 'flex';
        collapseIconContainer.style.alignItems = 'center';
        collapseIconContainer.style.justifyContent = 'center';
        collapseIconContainer.style.width = '24px'; // Circle size
        collapseIconContainer.style.height = '24px'; // Circle size
        collapseIconContainer.style.border = '2px #000'; // Circle border color
        collapseIconContainer.style.borderRadius = '50%'; // Make it a circle
        collapseIconContainer.style.marginRight = '5px'; // Space between icon and label
        commentLabel.appendChild(collapseIconContainer);

        const collapseIcon = document.createElement('i');
        collapseIcon.className = 'fa fa-play'; // Use fa-angle-right as collapse icon
        collapseIcon.setAttribute('aria-hidden', 'true');
        collapseIcon.style.fontSize = '12px'; // Icon size inside the circle
        collapseIconContainer.appendChild(collapseIcon);

        const labelText = document.createElement('span');
        labelText.textContent = commentText;
        commentLabel.appendChild(labelText);

        // Add comment textarea, hidden by default using data-toggle
        const textarea = document.createElement('textarea');
        textarea.id = 'commentInput';
        textarea.placeholder = '  Add a comment'; // Set placeholder text
        textarea.rows = '4'; // Set height to 4 lines
        textarea.style.width = '80%'; // Set width to 80% of body
        textarea.style.display = 'none'; // Hidden initially
        body.appendChild(textarea);

        // Toggle the visibility of the textarea when clicking on commentLabel
        commentLabel.onclick = function () {
            if (textarea.style.display === 'none') {
                textarea.style.display = 'block'; // Show textarea
                collapseIcon.className = 'fa fa-play fa-rotate-90'; // Change icon to down
            } else {
                textarea.style.display = 'none'; // Hide textarea
                collapseIcon.className = 'fa fa-play'; // Change icon to right
            }
        };

        dialog.appendChild(body);

        // Create modal-footer div
        const modalFooter = document.createElement('div');
        modalFooter.className = 'modal-footer';
        dialog.appendChild(modalFooter);

        // Create the Cancel button
        const cancelButton = document.createElement('button');
        cancelButton.textContent = 'Cancel';
        cancelButton.className = 'btn btn-default btn-radius';
        
        cancelButton.onclick = function () {
            hideDialog();
        };

        // Create the Accept button
        const acceptButton = document.createElement('button');
        acceptButton.textContent = 'Accept';
        acceptButton.className = 'btn btn-success btn-radius';

        // Create the Recheck button
        const recheckButton = document.createElement('button');
        recheckButton.textContent = 'Recheck';
        recheckButton.className = 'btn btn-warning';
        recheckButton.onclick = function () {
            hideDialog();
        };
        acceptButton.onclick = function () {
            accept(element);
            hideDialog();
        };
        if (inValid || count === 0) {
            modalFooter.appendChild(recheckButton);
        }
        else {
            modalFooter.appendChild(cancelButton);
            modalFooter.appendChild(acceptButton);
        }
    }

    // Function to hide and remove the dialog
    function hideDialog() {
        const dialog = document.getElementById('customDialog');
        const overlay = document.getElementById('dialogOverlay');
        if (dialog) {
            document.body.removeChild(dialog);
        }
        if (overlay) {
            document.body.removeChild(overlay);
        }
    }
    function accept(element) {
        let comment = $('#commentInput').val();
        let ids = autoGenCommission.getSelectedCommission('pending');
        const url = $(element).data('url');
        idtVisibilityHelper.toggleSpinner('pendingAcceptBtn');
        $.ajax({
            url: url,
            type: "post",
            contentType: "application/json",
            data: JSON.stringify({
                ids: ids,
                comment: comment
            }),
            success: function (response) {                
                if (response.status === "error") {
                    let error = `<b>ERROR:</b> ${response.message}, please kindly check again.`;
                    idtVisibilityHelper.showToast('error', error);
                    return;
                }
                if (response.data.length == 0)
                {
                    let error = `<b>ERROR:</b> ${ids.length} commission(s) are <b>accepted</b> failed, please kindly check again.`;
                    idtVisibilityHelper.showToast('error', error);
                    return;
                }

                idtVisibilityHelper.showToast('success', `<b>${response.data.length}</b> commission(s) are <b>accepted</b> successfully. You can find them in "Archive" tab or "Search tab"`);
                autoGenCommission.appendSelectedCommissionToTable('archive', ids, true, null);
                autoGenCommission.reloadCommissions('pending');
                autoGenCommission.reloadCommissions('archive');
                if (response.data.length === 1)
                {
                    let directUrl = '/Bonusable/CommissionSetup/Edit?id=' + response.data[0];
                    window.open(directUrl, '_blank');
                }
                
            },
            error: function (xhr) {
                let error = `<b>ERROR:</b> ${xhr.error().responseJSON.title}, please kindly check again.`;
                idtVisibilityHelper.showToast('error', error);
            },
            complete: function () {
                setTimeout(function ()
                {
                    hideDialog();
                    idtVisibilityHelper.toggleSpinner('pendingAcceptBtn');                   
                    showHideAcceptBtn();
                }, 2000);                
                
            }
        });
    }

    function isInvalid() {
        const selectedRows = Array.from(autoGenCommission.pendingSelectedItems.values()).filter(value => value['isChecked'] === true);
        if (selectedRows.length === 0) return true;
        return selectedRows.some(function (row) {
            return row['isInValidOl'] || row['isInValidProfile'];
        });
    }

    function isInvalidOl(selectedRows) {
        const hasEmptyOL = $(selectedRows).toArray().some(function (row) {
            const olSelect = $(row).closest('tr').find('.pending-objectiveLetterDocument');
            if (olSelect.is('span')) {
                return !olSelect.length || olSelect.text() === "";
            }
            else {
                return !olSelect.length || olSelect.val() === null;
            }
            
        });
        return hasEmptyOL;
    }

    function isInvalidProfile(selectedRows) {
        const hasEmptyProfile = $(selectedRows).toArray().some(function (row) {
            const profileSelect = $(row).closest('tr').find('.pending-profile');
            if (profileSelect.is('span')) {
                return !profileSelect.length || profileSelect.text() === "";
            }
            else {
                return !profileSelect.length || profileSelect.val() === null;
            }
        });
        return hasEmptyProfile;
    }

    function showHideAcceptBtn() {
        if (isInvalid()) {
            $('#pendingAcceptBtn').prop('disabled', true);
        }
        else
        {
            $('#pendingAcceptBtn').prop('disabled', false);
        }
    }

    
    /*Import*/
    function importFile() {
        let form = $('#frmUploadFile');
        let formData = new FormData(form[0]);
        let url = form.attr('action')

        $.ajax({
            url: url,
            type: 'POST',
            data: formData,
            processData: false,
            contentType: false,
            success: function (response) {
                if (response.success)
                {
                    idtVisibilityHelper.showToast('success', response.message);                    
                    autoGenCommission.reloadCommissions('pending');
                }
                else {
                    idtVisibilityHelper.showToast('error',response.errors);
                }
            },
            error: function (error) {                
                idtVisibilityHelper.showToast('error', error);
            },
            complete: function () {
                $('#modal').modal('hide');                
            }
        });
    }
    /*Download*/
    function download(element) {
        let closingYears = $('#pending-grid-closingYear').val();
        let managers = $('#pending-grid-manager').val();        
        const url = $(element).data('url');
        $.ajax({
            url: url,
            type: "post",
            contentType: "application/json",
            data: JSON.stringify({
                closingYear: closingYears,
                managerId: managers
            }),
            xhrFields: {
                responseType: 'blob'
            },
            success: function (blob) {
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = "AutoGen.xlsx";
                document.body.appendChild(a);
                a.click();
                a.remove();
                window.URL.revokeObjectURL(url);
            },
            error: function (xhr) {
                let error = `ERROR: ${xhr.error().responseJSON.title}, please kindly check again.`;
                idtVisibilityHelper.showToast('error', error);
            }
        });
    }
})();
/*global idtVisibilityHelper:false,idtHelper,toggleSpinner:false*/

let CustomPopupForReject = (function () {
    function CustomPopupForReject(number, msg) {
        this.message = msg || "";
        this.tpl =
            "<div class=\"popup alert alert-danger\" style=\"display:none;letter-spacing: -0.5px;background-color:#F3CACA;\">\n<button type=\"button\" class= \"close\" data-dismiss=\"alert\" aria-label=\"Close\"><span aria-hidden=\"true\">&times;</span>\n</button>\n\n<p class=\"content\">" + "<span style=\"font-weight: bold;\">" + number  +"</span>" + this.message + "</p>\n</div>";
    }
    return CustomPopupForReject;
}());
const autoGenReject = (function () {
    return {
        showDialog: showDialog,
        hideDialog: hideDialog,
        enableRejectBtn: enableRejectBtn,
    };

    //Enable reject button when at least one commission is selected
    function enableRejectBtn() {
        let selectedCommissionCount = Array.from(autoGenCommission.pendingSelectedItems.values()).filter(value => value['isChecked'] === true).length;
        if (selectedCommissionCount > 0) {
            $('#rejectBtn').removeAttr('disabled');
        } else {
            $('#rejectBtn').attr('disabled', 'disabled');
        }
    }
    // Function to create and display the dialog
    // Function to create and display the dialog
    function showDialog(element) {

        let contentText = 'Please add a comment to specify the reason for rejecting these commission(s).';
        let selectedCommissions = autoGenCommission.getSelectedCommission('pending');
        let count = selectedCommissions.length;
        let titleFirstPart = `Reject `;
        let titleSecondPart = ' commission(s)'
        // Create the overlay
        const overlay = document.createElement('div');
        overlay.id = 'rejectAutoGenDialogOverlay';
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        overlay.style.zIndex = '1002';
        document.body.appendChild(overlay);

        // Add click event to overlay to hide the dialog
        overlay.onclick = function () {
            hideDialog();
        };

        // Create the dialog container
        const dialog = document.createElement('div');
        dialog.id = 'rejectAutoGenDialog';
        dialog.style.position = 'fixed';
        dialog.style.top = '50%';
        dialog.style.left = '50%';
        dialog.style.transform = 'translate(-50%, -50%)';
        dialog.style.width = '800px';
        dialog.style.border = '1px solid #ccc';
        dialog.style.padding = '20px';
        dialog.style.backgroundColor = 'white';
        dialog.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.1)';
        dialog.style.zIndex = '1005';
        document.body.appendChild(dialog);

        // Stop click events on the dialog itself from closing the dialog
        dialog.onclick = function (event) {
            event.stopPropagation(); // Prevent click from bubbling to overlay
        };

        // Create the title element
        const header = document.createElement('div');
        header.className = 'modal-header';        


        const dialogTitle = document.createElement('h4');
        dialogTitle.className = 'modal-title';
        dialogTitle.style.textAlign = 'right';
        header.appendChild(dialogTitle);

        const dialogTitleFirstPart = document.createElement('span');
        dialogTitleFirstPart.textContent = titleFirstPart;
        dialogTitle.appendChild(dialogTitleFirstPart);

        const dialogTitleMid = document.createElement('span');
        dialogTitleMid.textContent = count;
        dialogTitleMid.style.color = '#A50050';
        dialogTitle.appendChild(dialogTitleMid);

        const dialogTitleSecondPart = document.createElement('span');
        dialogTitleSecondPart.textContent = titleSecondPart;
        dialogTitle.appendChild(dialogTitleSecondPart);

        dialog.appendChild(header);

        const body = document.createElement('div');
        body.className = 'modal-body';
        body.style.width = '100%';

        // Create the content element
        const dialogContent = document.createElement('p');
        dialogContent.textContent = contentText;
        dialogContent.style.fontWeight = 'bold'; // Make content bold
        body.appendChild(dialogContent);

        // Add comment textarea, hidden by default using data-toggle
        const textarea = document.createElement('textarea');
        textarea.id = 'rejectCommentInput';
        textarea.placeholder = ' Add a comment'; // Set placeholder text
        textarea.rows = '4'; // Set height to 4 lines
        textarea.style.width = '100%'; // Set width to 80% of body
        textarea.oninput = function () {
            if ($('#rejectCommentInput').val().trim() !== '') {
                $('#confirmRejectBtn').removeAttr('disabled');
            } else {
                $('#confirmRejectBtn').attr('disabled', 'disabled');
            }

        };
        body.appendChild(textarea);

        dialog.appendChild(body);

        // Create modal-footer div
        const modalFooter = document.createElement('div');
        modalFooter.className = 'modal-footer';
        dialog.appendChild(modalFooter);

        // Create the Cancel button
        const cancelButton = document.createElement('button');
        cancelButton.textContent = 'Cancel';
        cancelButton.className = 'btn btn-default';
        cancelButton.onclick = function () {
            hideDialog();
        };

        // Create the Reject button
        const rejectButton = document.createElement('button');
        rejectButton.textContent = 'Reject';
        rejectButton.className = 'btn btn-danger';
        rejectButton.id = 'confirmRejectBtn';
        rejectButton.disabled = true;
        rejectButton.style = 'border-radius: 4px;'
        rejectButton.onclick = function () {
            reject(element);
            hideDialog();
        };
        modalFooter.appendChild(cancelButton);
        modalFooter.appendChild(rejectButton);
    }

    // Function to hide and remove the dialog
    function hideDialog() {
        const dialog = document.getElementById('rejectAutoGenDialog');
        const overlay = document.getElementById('rejectAutoGenDialogOverlay');
        if (dialog) {
            document.body.removeChild(dialog);
        }
        if (overlay) {
            document.body.removeChild(overlay);
        }
    }
    function reject(element) {
        let comment = $('#rejectCommentInput').val();
        let ids = autoGenCommission.getSelectedCommission('pending');
        const url = $(element).data('url');
        $.ajax({
            url: url,
            type: "post",
            contentType: "application/json",
            data: JSON.stringify({
                ids: ids,
                comment: comment
            }),
            success: function (response) {
                if (response.status === "error") {
                    MAF.Utils.showError(response.message ?? "An issue occured while rejecting pending commissions");
                    return;
                }
                showToad(new CustomPopupForReject(`${ids.length}`, ` commission(s) are <b>rejected</b> successfully. You can find them in "Archive" tab`));
                autoGenCommission.appendSelectedCommissionToTable('archive', ids, false, Rejected);
                autoGenCommission.reloadCommissions('pending');
                autoGenCommission.reloadCommissions('archive');
                $('#rejectBtn').attr('disabled', 'disabled');
                autoGenCommission.removeChangedDataById(ids);
            },
            error: function (xhr) {
                let error = `ERROR: ${xhr.error().responseJSON.title}, please kindly check again.`;
                MAF.Utils.showError(error);
            },
            always: function () {
                hideDialog();
            }
        });
    }

    function showToad(n) {
        let $tpl = $(n.tpl);
        $("body").append($tpl);
        $tpl.show(500);
        setTimeout(function () {
            $tpl.hide("fast").remove();
        }, 5000);
    }

})();
/*global idtVisibilityHelper:false,idtHelper,toggleSpinner:false*/
const Rejected = "Rejected";
const Pending = "Pending";
const Accepted = "Accepted";
const Open = "Open";

let CustomPopupForReopen = (function () {
    function CustomPopupForReopen(number, msg) {
        this.message = msg || "";
        this.tpl =
            "<div class=\"popup alert alert-success\" style=\"display:none;letter-spacing: -0.5px;\">\n<button type=\"button\" class= \"close\" data-dismiss=\"alert\" aria-label=\"Close\"><span aria-hidden=\"true\">&times;</span>\n</button>\n\n<p class=\"content\">" + "<span style=\"font-weight: bold;\">" + number + "</span>" + this.message + "</p>\n</div>";
    }
    return CustomPopupForReopen;
}());
const autoGenReopen = (function () {
    return {
        showDialog: showDialog,
        hideDialog: hideDialog,
        enableReopenBtn: enableReopenBtn,
    };

    //Enable reject button when at least one rejected commission is selected
    function enableReopenBtn() {
        if (!isSelectedInValid()) {
            $('#reopenBtn').removeAttr('disabled');
        } else {
            $('#reopenBtn').attr('disabled', 'disabled');
        }
    }

    function isSelectedInValid() {
        const selectedRows = Array.from(autoGenCommission.archiveSelectedItems.values()).filter(value => value['isChecked'] === true);
        if (selectedRows.length === 0) return true;
        return selectedRows.some(row => row['status'] !== Rejected);
    }

    // Function to create and display the dialog
    // Function to create and display the dialog
    function showDialog(element) {

        let contentText = 'Reopened commission will change status from "Rejected" to "Pending". Do you want to continue?';
        let selectedCommissions = autoGenCommission.getSelectedCommission('archive');
        let count = selectedCommissions.length;
        let titleFirstPart = `Reopen `;
        let titleSecondPart = ' commission(s)';
        // Create the overlay
        const overlay = document.createElement('div');
        overlay.id = 'reOpenAutoGendialogOverlay';
        overlay.style.position = 'fixed';
        overlay.style.top = '0';
        overlay.style.left = '0';
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        overlay.style.zIndex = '999';
        document.body.appendChild(overlay);        

        // Add click event to overlay to hide the dialog
        overlay.onclick = function () {
            hideDialog();
        };

        // Create the dialog container
        const dialog = document.createElement('div');
        dialog.id = 'reopenAutoGenDialog';
        dialog.style.position = 'fixed';
        dialog.style.top = '50%';
        dialog.style.left = '50%';
        dialog.style.transform = 'translate(-50%, -50%)';
        dialog.style.width = '800px';
        dialog.style.border = '1px solid #ccc';
        dialog.style.padding = '20px';
        dialog.style.backgroundColor = 'white';
        dialog.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.1)';
        dialog.style.zIndex = '1000';
        document.body.appendChild(dialog);        

        // Stop click events on the dialog itself from closing the dialog
        dialog.onclick = function (event) {
            event.stopPropagation(); // Prevent click from bubbling to overlay
        };

        // Create the title element
        const header = document.createElement('div');
        header.className = 'modal-header';

        const dialogTitle = document.createElement('h4');
        dialogTitle.className = 'modal-title';
        dialogTitle.style.textAlign = 'right';
        header.appendChild(dialogTitle);

        const dialogTitleFirstPart = document.createElement('span');
        dialogTitleFirstPart.textContent = titleFirstPart;
        dialogTitle.appendChild(dialogTitleFirstPart);

        const dialogTitleMid = document.createElement('span');
        dialogTitleMid.textContent = count;
        dialogTitleMid.style.color = '#A50050';
        dialogTitle.appendChild(dialogTitleMid);

        const dialogTitleSecondPart = document.createElement('span');
        dialogTitleSecondPart.textContent = titleSecondPart;
        dialogTitle.appendChild(dialogTitleSecondPart);

        dialog.appendChild(header);

        const body = document.createElement('div');
        body.className = 'modal-body';

        // Create the content element
        const dialogContent = document.createElement('p');
        dialogContent.textContent = contentText;
        dialogContent.style.fontWeight = 'bold'; // Make content bold
        body.appendChild(dialogContent);

        dialog.appendChild(body);

        // Create modal-footer div
        const modalFooter = document.createElement('div');
        modalFooter.className = 'modal-footer';
        dialog.appendChild(modalFooter);

        // Create the Cancel button
        const cancelButton = document.createElement('button');
        cancelButton.textContent = 'Cancel';
        cancelButton.className = 'btn btn-default';
        cancelButton.onclick = function () {
            hideDialog();
        };

        // Create the Reopen button
        const reopenButton = document.createElement('button');
        reopenButton.textContent = 'Reopen';
        reopenButton.className = 'btn btn-success';
        reopenButton.style = "border-radius: 4px;"
        reopenButton.onclick = function () {
            reopen(element);
            hideDialog();
        };
        modalFooter.appendChild(cancelButton);
        modalFooter.appendChild(reopenButton);
    }

    // Function to hide and remove the dialog
    function hideDialog() {
        const dialog = document.getElementById('reopenAutoGenDialog');
        const overlay = document.getElementById('reOpenAutoGendialogOverlay');
        if (dialog) {
            document.body.removeChild(dialog);
        }
        if (overlay) {
            document.body.removeChild(overlay);
        }
    }
    function reopen(element) {
        let comment = $('#commentInput').val();
        let ids = autoGenCommission.getSelectedCommission('archive');
        const url = $(element).data('url');
        $.ajax({
            url: url,
            type: "post",
            contentType: "application/json",
            data: JSON.stringify({
                ids: ids,
                comment: comment
            }),
            success: function (response) {
                if (response.status === "error") {
                    MAF.Utils.showError(response.message ?? "An issue occured while reopening rejected commissions");
                    return;
                }
                showToad(new CustomPopupForReopen(`${ids.length}`, ` commission(s) are <b>reopened</b> successfully. You can find them in "Pending" tab`));
                autoGenCommission.appendSelectedCommissionToTable('pending', ids, false, null);
                autoGenCommission.reloadCommissions('pending');
                autoGenCommission.reloadCommissions('archive');
                $('#reopenBtn').attr('disabled', 'disabled');
            },
            error: function (xhr) {
                let error = `ERROR: ${xhr.error().responseJSON.title}, please kindly check again.`;
                MAF.Utils.showError(error);
            },
            always: function () {
                hideDialog();
            }
        });
    }

    function showToad(n) {
        let $tpl = $(n.tpl);
        $("body").append($tpl);
        $tpl.show(500);
        setTimeout(function () {
            $tpl.hide("fast").remove();
        }, 5000);
    }
    
})();
