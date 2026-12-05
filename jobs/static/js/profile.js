// profile.js
$(function () {
    // Log when the profile JS is loaded
    console.log('Profile JS loaded');

    // Store clean templates for education and work formsets
    let educationTemplate = null;
    let workTemplate = null;

    // Create clean templates by cloning the first empty forms
    function createCleanTemplates() {
        let educationEntries = $('#education-formset .education-entry');
        if (educationEntries.length > 0) {
            let lastEducationEntry = educationEntries.last();
            educationTemplate = lastEducationEntry.clone(true);
            educationTemplate.find('input, select, textarea').each(function() {
                let $this = $(this);
                if ($this.attr('type') === 'hidden') {
                    if ($this.attr('name') && $this.attr('name').endsWith('-id')) {
                        $this.val('');
                    }
                    if ($this.attr('name') && $this.attr('name').endsWith('-DELETE')) {
                        $this.prop('checked', false);
                    }
                } else {
                    $this.val('');
                    if ($this.is(':checkbox')) {
                        $this.prop('checked', false);
                    }
                    if ($this.is('select')) {
                        $this.prop('selectedIndex', 0);
                    }
                }
            });
        }
        let workEntries = $('#work-formset .work-entry');
        if (workEntries.length > 0) {
            let lastWorkEntry = workEntries.last();
            workTemplate = lastWorkEntry.clone(true);
            workTemplate.find('input, select, textarea').each(function() {
                let $this = $(this);
                if ($this.attr('type') === 'hidden') {
                    if ($this.attr('name') && $this.attr('name').endsWith('-id')) {
                        $this.val('');
                    }
                    if ($this.attr('name') && $this.attr('name').endsWith('-DELETE')) {
                        $this.prop('checked', false);
                    }
                } else {
                    $this.val('');
                    if ($this.is(':checkbox')) {
                        $this.prop('checked', false);
                    }
                    if ($this.is('select')) {
                        $this.prop('selectedIndex', 0);
                    }
                }
            });
        } else {
            // If no work entries, use the hidden template
            let $template = $('#work-form-template .work-entry');
            if ($template.length) {
                workTemplate = $template.clone(true);
                workTemplate.find('input, select, textarea').each(function() {
                    let $this = $(this);
                    if ($this.attr('type') === 'hidden') {
                        if ($this.attr('name') && $this.attr('name').endsWith('-id')) {
                            $this.val('');
                        }
                        if ($this.attr('name') && $this.attr('name').endsWith('-DELETE')) {
                            $this.prop('checked', false);
                        }
                    } else {
                        $this.val('');
                        if ($this.is(':checkbox')) {
                            $this.prop('checked', false);
                        }
                        if ($this.is('select')) {
                            $this.prop('selectedIndex', 0);
                        }
                    }
                });
            }
        }
    }
    createCleanTemplates();

    // Initialize custom file input for resume upload
    if (window.bsCustomFileInput) bsCustomFileInput.init();

    // Handle file input change and show preview
    $('.custom-file-input').on('change', function() {
        let fileName = $(this).val().split('\\').pop();
        $(this).next('.custom-file-label').html(fileName);
        if (fileName) {
            let file = this.files[0];
            let fileSize = formatFileSize(file.size);
            let previewHtml = `
                <div class="resume-preview" id="resume-preview">
                    <div class="file-info">
                        <div class="file-name">${fileName}</div>
                        <div class="file-size">${fileSize}</div>
                    </div>
                    <button type="button" class="remove-resume" id="remove-resume" title="Remove resume">×</button>
                </div>
            `;
            $('#resume-preview').remove();
            $('.resume-upload-container').append(previewHtml);
        }
    });

    // Track if update was triggered by the update button
    let updateButtonClicked = false;
    $('#update-profile').on('click', function() {
        updateButtonClicked = true;
    });

    // Remove resume button logic
    $(document).on('click', '#remove-resume', function() {
        let fileInput = $('.custom-file-input');
        fileInput.val('');
        fileInput.next('.custom-file-label').html('Choose file');
        $('#resume-preview').remove();
        
        // Add hidden input for resume removal
        if (!$('#remove_resume_flag').length) {
            $('<input>').attr({
                type: 'hidden',
                id: 'remove_resume_flag',
                name: 'remove_resume',
                value: 'true'
            }).appendTo('#profile-form');
        }
        
        // Submit the form to remove the resume
        updateButtonClicked = false;
        $('#profile-form').submit();
    });

    // Format file size for display
    function formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // Main tabs navigation for profile sections
    $('#profileTabs a').on('click', function (e) {
        e.preventDefault();
        $(this).tab('show');
    });

    // Initialize Flatpickr for date fields
    if (window.flatpickr) {
        flatpickr("input[name$='graduation_year'], input[name$='start_date'], input[name$='end_date']", {
            dateFormat: 'Y-m-d',
            maxDate: 'today'
        });
    }

    // Add education entry to formset
    $('#add-education').click(function() {
        if (!educationTemplate) {
            console.error('Education template not found');
            return;
        }
        let newForm = educationTemplate.clone(true);
        newForm.removeClass('deleted').show();
        let currentCount = $('#education-formset .education-entry').filter(function() {
            let del = $(this).find('input[name$="-DELETE"]');
            return !(del.length && del.prop('checked'));
        }).length;
        newForm.find('input, select, textarea, label').each(function() {
            let $this = $(this);
            let name = $this.attr('name');
            let id = $this.attr('id');
            let labelFor = $this.attr('for');
            if ($this.attr('type') === 'hidden') {
                if (name && name.endsWith('-id')) $this.val('');
                if (name && name.endsWith('-DELETE')) $this.prop('checked', false);
            } else {
                $this.val('').trigger('change');
                if ($this.is(':checkbox')) $this.prop('checked', false);
                if ($this.is('select')) $this.prop('selectedIndex', 0);
            }
            if (name && name.match(/^education_formset-\d+-/)) {
                $this.attr('name', name.replace(/^education_formset-\d+-/, `education_formset-${currentCount}-`));
            }
            if (id && id.match(/^id_education_formset-\d+-/)) {
                $this.attr('id', id.replace(/^id_education_formset-\d+-/, `id_education_formset-${currentCount}-`));
            }
            if (labelFor && labelFor.match(/^id_education_formset-\d+-/)) {
                $this.attr('for', labelFor.replace(/^id_education_formset-\d+-/, `id_education_formset-${currentCount}-`));
            }
        });
        newForm.find('.invalid-feedback').text('').hide();
        newForm.find('.is-invalid').removeClass('is-invalid');
        $('#education-formset').append(newForm);
        if (window.flatpickr) flatpickr(newForm.find("input[name$='graduation_year']"), { dateFormat: 'Y-m-d', maxDate: 'today' });
        updateFormsetIndices();
        console.log('Education entry added successfully');
    });

    // Add work entry to formset
    $('#add-work').click(function() {
        if (!workTemplate) {
            console.error('Work template not found');
            return;
        }
        let newForm = workTemplate.clone(true);
        newForm.removeClass('deleted').show();
        let currentCount = $('#work-formset .work-entry').filter(function() {
            let del = $(this).find('input[name$="-DELETE"]');
            return !(del.length && del.prop('checked'));
        }).length;
        newForm.find('input, select, textarea, label').each(function() {
            let $this = $(this);
            let name = $this.attr('name');
            let id = $this.attr('id');
            let labelFor = $this.attr('for');
            if ($this.attr('type') === 'hidden') {
                if (name && name.endsWith('-id')) $this.val('');
                if (name && name.endsWith('-DELETE')) $this.prop('checked', false);
            } else {
                $this.val('').trigger('change');
                if ($this.is(':checkbox')) $this.prop('checked', false);
                if ($this.is('select')) $this.prop('selectedIndex', 0);
            }
            if (name && name.match(/^work_formset-\d+-/)) {
                $this.attr('name', name.replace(/^work_formset-\d+-/, `work_formset-${currentCount}-`));
            }
            if (id && id.match(/^id_work_formset-\d+-/)) {
                $this.attr('id', id.replace(/^id_work_formset-\d+-/, `id_work_formset-${currentCount}-`));
            }
            if (labelFor && labelFor.match(/^id_work_formset-\d+-/)) {
                $this.attr('for', labelFor.replace(/^id_work_formset-\d+-/, `id_work_formset-${currentCount}-`));
            }
        });
        newForm.find('.invalid-feedback').text('').hide();
        newForm.find('.is-invalid').removeClass('is-invalid');
        $('#work-formset').append(newForm);
        if (window.flatpickr) flatpickr(newForm.find("input[name$='start_date'], input[name$='end_date']"), { dateFormat: 'Y-m-d', maxDate: 'today' });
        let currentlyWorkingCheckbox = newForm.find("input[name$='currently_working']");
        if (currentlyWorkingCheckbox.length) handleCurrentlyWorking(currentlyWorkingCheckbox[0]);
        updateFormsetIndices();
        console.log('Work entry added successfully');
    });

    // Remove education entry (mark for deletion, hide only)
    $(document).on('click', '.remove-education', function() {
        var entry = $(this).closest('.education-entry');
        entry.find('input[type=checkbox][name$="-DELETE"]').prop('checked', true);
        entry.hide();
    });

    // Remove work entry (mark for deletion, hide only)
    $(document).on('click', '.remove-work', function() {
        var entry = $(this).closest('.work-entry');
        entry.find('input[type=checkbox][name$="-DELETE"]').prop('checked', true);
        entry.hide();
    });

    // Handle currently working checkbox for work experience
    function handleCurrentlyWorking(checkbox) {
        const entry = $(checkbox).closest('.work-entry');
        const endDateField = entry.find("input[name$='end_date']");
        const endDateLabel = endDateField.prev('label');
        if (checkbox.checked) {
            endDateField.prop('disabled', true).val('');
            endDateLabel.removeClass('required');
        } else {
            endDateField.prop('disabled', false);
            endDateLabel.addClass('required');
        }
    }
    $(document).on('change', "input[name$='currently_working']", function() {
        handleCurrentlyWorking(this);
    });
    $("input[name$='currently_working']").each(function() {
        handleCurrentlyWorking(this);
    });

    // Update formset indices and TOTAL_FORMS for Django formsets
    function updateFormsetIndices() {
        // EDUCATION
        let $allEduEntries = $('#education-formset .education-entry');
        let $visibleEduEntries = $allEduEntries.filter(function() {
            let del = $(this).find('input[name$="-DELETE"]');
            return !(del.length && del.prop('checked'));
        });
        $visibleEduEntries.each(function(i) {
            $(this).find('input, select, textarea, label').each(function() {
                let $this = $(this);
                let name = $this.attr('name');
                if (name && name.match(/^education_formset-\d+-/)) {
                    $this.attr('name', name.replace(/^education_formset-\d+-/, `education_formset-${i}-`));
                }
                let id = $this.attr('id');
                if (id && id.match(/^id_education_formset-\d+-/)) {
                    $this.attr('id', id.replace(/^id_education_formset-\d+-/, `id_education_formset-${i}-`));
                }
                let labelFor = $this.attr('for');
                if (labelFor && labelFor.match(/^id_education_formset-\d+-/)) {
                    $this.attr('for', labelFor.replace(/^id_education_formset-\d+-/, `id_education_formset-${i}-`));
                }
            });
        });
        // Set TOTAL_FORMS to all entries, not just visible
        $('#id_education_formset-TOTAL_FORMS').val($allEduEntries.length);

        // WORK
        let $allWorkEntries = $('#work-formset .work-entry');
        let $visibleWorkEntries = $allWorkEntries.filter(function() {
            let del = $(this).find('input[name$="-DELETE"]');
            return !(del.length && del.prop('checked'));
        });
        $visibleWorkEntries.each(function(i) {
            $(this).find('input, select, textarea, label').each(function() {
                let $this = $(this);
                let name = $this.attr('name');
                if (name && name.match(/^work_formset-\d+-/)) {
                    $this.attr('name', name.replace(/^work_formset-\d+-/, `work_formset-${i}-`));
                }
                let id = $this.attr('id');
                if (id && id.match(/^id_work_formset-\d+-/)) {
                    $this.attr('id', id.replace(/^id_work_formset-\d+-/, `id_work_formset-${i}-`));
                }
                let labelFor = $this.attr('for');
                if (labelFor && labelFor.match(/^id_work_formset-\d+-/)) {
                    $this.attr('for', labelFor.replace(/^id_work_formset-\d+-/, `id_work_formset-${i}-`));
                }
            });
        });
        // Set TOTAL_FORMS to all entries, not just visible
        $('#id_work_formset-TOTAL_FORMS').val($allWorkEntries.length);
        // Debug: log all field names and values
        console.log('--- EDUCATION FIELDS ---');
        $visibleEduEntries.each(function(i) {
            $(this).find('input, select, textarea').each(function() {
                let $this = $(this);
                if ($this.attr('name')) {
                    console.log($this.attr('name'), '=', $this.val());
                }
            });
        });
        console.log('--- WORK FIELDS ---');
        $visibleWorkEntries.each(function(i) {
            $(this).find('input, select, textarea').each(function() {
                let $this = $(this);
                if ($this.attr('name')) {
                    console.log($this.attr('name'), '=', $this.val());
                }
            });
        });
        console.log(`Updated formset indices - Education: ${$allEduEntries.length}, Work: ${$allWorkEntries.length}`);
    }

    // --- Country flag update logic ---
    // Updates the flag icon next to the country code select
    var $countrySelect = $('#country-code-select');
    var $flagImg = $('#country-flag');
    function updateFlag() {
        var flagCode = $countrySelect.find('option:selected').data('flag');
        if (flagCode) {
            $flagImg.attr('src', 'https://flagcdn.com/24x18/' + flagCode + '.png');
        }
    }
    $countrySelect.on('change', updateFlag);
    updateFlag(); // Set flag on page load
    // --- End country flag update logic ---

    // --- Country code/phone sync on page load ---
    // Syncs the country code select and phone input value
    var $phoneInput = $('input[name="phone"]');
    var phoneVal = $phoneInput.val();
    var foundCode = null;
    $countrySelect.find('option').each(function() {
        var code = $(this).val();
        if (phoneVal && phoneVal.startsWith(code)) {
            foundCode = code;
            $countrySelect.val(code);
            $phoneInput.val(phoneVal.slice(code.length));
            updateFlag();
            return false; // break loop
        }
    });
    // --- End country code/phone sync on page load ---

    // Handle profile form submission with AJAX
    $('#profile-form').on('submit', function(e) {
        console.log('Profile form submit handler triggered');
        e.preventDefault();
        var $form = $(this);
        $('.alert').remove();
        $('.invalid-feedback').hide();
        $('.is-invalid').removeClass('is-invalid');
        updateFormsetIndices();
        // Remove any template fields with __prefix__ in the name
        $form.find('[name*="__prefix__"]').remove();
        // --- Country code logic start ---
        var countryCode = $form.find('#country-code-select').val();
        var $phoneInput = $form.find('input[name="phone"]');
        if ($phoneInput.length && countryCode) {
            var phoneVal = $phoneInput.val().trim();
            // Remove any leading country code (even if user typed it)
            $countrySelect.find('option').each(function() {
                var code = $(this).val();
                if (phoneVal.startsWith(code)) {
                    phoneVal = phoneVal.slice(code.length);
                }
            });
            $phoneInput.val(countryCode + phoneVal);
        }
        // --- Country code logic end ---
        // Use FormData for file upload
        var formData = new FormData(this);
        formData.append('update_profile', 'Update Profile');
        console.log('FormData being sent:', formData);
        $.ajax({
            url: window.location.pathname,
            type: 'POST',
            data: formData,
            processData: false, // Important for file upload
            contentType: false, // Important for file upload
            headers: {
                'X-CSRFToken': $('[name=csrfmiddlewaretoken]').val(),
                'X-Requested-With': 'XMLHttpRequest'
            },
            success: function(response) {
                console.log('AJAX success', response);
                if (response.success) {
                    $('html, body').animate({ scrollTop: 0 }, 'fast');
                    // Remove all existing alerts before showing new one
                    $('.alert').remove();
                    if (updateButtonClicked) {
                        $('<div class="alert alert-success">Profile updated successfully!</div>')
                            .insertBefore($form)
                            .delay(5000)
                            .fadeOut(function() { $(this).remove(); });
                    }
                    // --- Re-run country code/phone sync after update ---
                    var phoneVal = $phoneInput.val();
                    $countrySelect.find('option').each(function() {
                        var code = $(this).val();
                        if (phoneVal && phoneVal.startsWith(code)) {
                            $countrySelect.val(code);
                            $phoneInput.val(phoneVal.slice(code.length));
                            updateFlag();
                            return false;
                        }
                    });
                    // --- End re-sync ---
                    // Only reset file input and preview if a new file was uploaded or resume was removed
                    var fileInputHadValue = $('.custom-file-input').val();
                    var removeResumeFlag = $('#remove_resume_flag').length > 0;
                    if (fileInputHadValue || removeResumeFlag) {
                        $('.custom-file-input').val('');
                        $('.custom-file-label').html('Choose file');
                        $('#resume-preview').remove();
                        $('#resume-preview-container').hide();
                        $('#current-resume').show();
                    }
                } else {
                    let errorMsg = 'Error updating profile. ';
                    if (response.errors) {
                        errorMsg += 'Please check the form for errors.';
                        displayFormErrors(response.errors);
                    }
                    $('<div class="alert alert-danger">' + errorMsg + '</div>')
                        .insertBefore($form)
                        .delay(5000)
                        .fadeOut(function() { $(this).remove(); });
                }
            },
            error: function(xhr, status, error) {
                console.log('AJAX error', xhr, status, error);
                console.log('Response text:', xhr.responseText);
                let errorMsg = 'Error updating profile. ';
                try {
                    let response = JSON.parse(xhr.responseText);
                    if (response.error) {
                        errorMsg += response.error;
                    } else if (response.errors) {
                        errorMsg += 'Please check the form for errors.';
                        displayFormErrors(response.errors);
                    }
                } catch (e) {
                    errorMsg += 'Server error occurred. Please try again.';
                    console.log('Could not parse error response:', e);
                }
                $('<div class="alert alert-danger">' + errorMsg + '</div>')
                    .insertBefore($form)
                    .delay(5000)
                    .fadeOut(function() { $(this).remove(); });
            }
        });
        return false;
    });

    // Display form errors returned from the server
    function displayFormErrors(errors) {
        Object.keys(errors).forEach(function(key) {
            if (key === 'form') {
                Object.keys(errors[key]).forEach(function(field) {
                    let fieldError = errors[key][field];
                    let fieldElement = $('[name="' + field + '"]');
                    if (fieldElement.length) {
                        fieldElement.addClass('is-invalid');
                        fieldElement.next('.invalid-feedback').text(fieldError).show();
                    }
                });
            } else if (key === 'education_formset') {
                Object.keys(errors[key]).forEach(function(index) {
                    let formErrors = errors[key][index];
                    Object.keys(formErrors).forEach(function(field) {
                        let fieldError = formErrors[field];
                        let fieldElement = $(`[name="education_formset-${index}-${field}"]`);
                        if (fieldElement.length) {
                            fieldElement.addClass('is-invalid');
                            fieldElement.next('.invalid-feedback').text(fieldError).show();
                        }
                    });
                });
            } else if (key === 'work_formset') {
                Object.keys(errors[key]).forEach(function(index) {
                    let formErrors = errors[key][index];
                    Object.keys(formErrors).forEach(function(field) {
                        let fieldError = formErrors[field];
                        let fieldElement = $(`[name="work_formset-${index}-${field}"]`);
                        if (fieldElement.length) {
                            fieldElement.addClass('is-invalid');
                            fieldElement.next('.invalid-feedback').text(fieldError).show();
                        }
                    });
                });
            }
        });
    }

    // Add eye icon toggle to password fields in the password form
    $('#password-form input[type="password"]').each(function() {
        const $input = $(this);
        // Wrap input in a relative div for positioning
        $input.wrap('<div class="password-toggle-wrapper" style="position:relative;"></div>');
        // Add the eye icon
        const $icon = $('<span class="toggle-password" style="position:absolute;right:12px;top:50%;transform:translateY(-50%);cursor:pointer;"><i class="fa fa-eye"></i></span>');
        $input.after($icon);

        $icon.on('click', function() {
            const type = $input.attr('type') === 'password' ? 'text' : 'password';
            $input.attr('type', type);
            $(this).find('i').toggleClass('fa-eye fa-eye-slash');
        });
    });
});
