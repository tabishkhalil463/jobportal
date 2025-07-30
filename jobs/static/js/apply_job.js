$(function () {
    // Remove required attributes from template forms to prevent validation errors
    function removeRequiredFromTemplates() {
        $('#education-template input, #education-template select, #education-template textarea').removeAttr('required data-required');
        $('#work-template input, #work-template select, #work-template textarea').removeAttr('required data-required');
    }
    
    // Call on page load
    // removeRequiredFromTemplates();

    // --- Tab Navigation Fix ---
    // Handles tab switching for the multi-step form
    $(document).on('click', '.tab', function() {
        var targetTab = $(this).data('tab');
        $('.tab').removeClass('active');
        $(this).addClass('active');
        $('.tab-pane').removeClass('active');
        $('#' + targetTab).addClass('active');
    });

    // When using next-tab/prev-tab buttons, also update the tab navigation
    $(document).on('click', '.next-tab', function() {
        const currentTab = $(this).closest('.tab-pane').attr('id');
        const nextTab = $(this).data('next');
        if (validateTab(currentTab)) {
            $('.tab, .tab-pane').removeClass('active');
            $('.tab[data-tab="' + nextTab + '"]').addClass('active');
            $('#' + nextTab).addClass('active');
            if (nextTab === 'review') {
                populateReviewTab();
            }
        }
    });
    $(document).on('click', '.prev-tab', function() {
        const prevTab = $(this).data('prev');
        $('.tab, .tab-pane').removeClass('active');
        $('.tab[data-tab="' + prevTab + '"]').addClass('active');
        $('#' + prevTab).addClass('active');
    });
    // --- End Tab Navigation Fix ---

    // === Mappings for displaying full names in review tab ===
    const UNIVERSITY_MAP = {
        "NUST": "National University of Sciences and Technology (NUST)",
        "LUMS": "Lahore University of Management Sciences (LUMS)",
        "UET": "University of Engineering and Technology (UET)",
        "PU": "University of the Punjab",
        "KU": "University of Karachi",
        "COMSATS": "COMSATS University Islamabad",
        "QAU": "Quaid-i-Azam University",
        "Aga Khan": "Aga Khan University",
        "IBA": "Institute of Business Administration",
        "GCU": "Government College University",
        "Other": "Other"
    };

    const DEGREE_MAP = {
        "BS": "Bachelor of Science (BS)",
        "MS": "Master of Science (MS)",
        "BEd": "Bachelor of Education (BEd)",
        "BSc": "Bachelor of Science (BSc)",
        "PhD": "Doctor of Philosophy (PhD)",
        "BA": "Bachelor of Arts (BA)",
        "MA": "Master of Arts (MA)",
        "MBA": "Master of Business Administration (MBA)",
        "Other": "Other"
    };
    // --- Populate Review Tab ---
    // Fills the review tab with all entered information for final review
    function populateReviewTab() {
        const $reviewContent = $('#review-content');
        $reviewContent.empty();

        // Personal Information
        let personalInfoHtml = '<h4>Personal Information</h4><ul>';
        $('#info .form-group').each(function() {
            const $label = $(this).find('label').first();
                const labelText = $label.text().replace('*', '').trim();

            // Special handling for phone field
            if ($label.attr('for') === 'id_phone') {
                const countryCode = $('#country-code-select').val() || '';
                const phoneVal = $('#id_phone').val() || '';
                const value = phoneVal ? (countryCode + phoneVal) : 'Not provided';
                personalInfoHtml += `<li><strong>${labelText}:</strong> ${value}</li>`;
                return; // Skip to next .form-group
            }

            // Handle all other fields as before
            const $input = $(this).find('input, select, textarea').first();
                let value = '';
                if ($input.attr('id') === 'id_skills') {
                    value = $input.val() ? $input.val().join(', ') : 'None';
            } else if ($input.attr('type') === 'file') {
                    const fileInput = $input[0];
                    if (fileInput && fileInput.files && fileInput.files.length > 0) {
                        value = fileInput.files[0].name;
                    } else {
                        value = 'Not provided';
                    }
                } else {
                    value = $input.val() || 'Not provided';
                }
                personalInfoHtml += `<li><strong>${labelText}:</strong> ${value}</li>`;
        });
        personalInfoHtml += '</ul>';

        // Education
        let educationHtml = '<h4>Education</h4>';
        const $educationEntries = $('#education-formset .education-entry').filter(function() {
            return !$(this).hasClass('d-none') && !$(this).hasClass('deleted') && !$(this).hasClass('template');
        });
        if ($educationEntries.length === 0) {
            educationHtml += '<p>No education entries provided.</p>';
        } else {
            $educationEntries.each(function(index) {
                educationHtml += `<div><h5>Education Entry ${index + 1}</h5><ul>`;
                const $entry = $(this);
                $entry.find('.form-group').each(function() {
                    const $labels = $(this).find('label');
                    const $inputs = $(this).find('input, select, textarea');
                    $labels.each(function(i, label) {
                        const $label = $(label);
                        const labelText = $label.text().replace('*', '').trim();
                        const $input = $inputs.eq(i);
                        let value = '';
                        if ($input.is(':checkbox')) {
                            value = $input.is(':checked') ? 'Yes' : 'No';
                        } else {
                            value = $input.val() || 'Not provided';
                        }
                        // Map university and degree codes to full names
                        if ($input.attr('name') && $input.attr('name').includes('university')) {
                            value = UNIVERSITY_MAP[$input.val()] || $input.val() || 'Not provided';
                        }
                        if ($input.attr('name') && $input.attr('name').includes('degree')) {
                            value = DEGREE_MAP[$input.val()] || $input.val() || 'Not provided';
                        }
                        if ($input.val() === 'Other' && $input.is('select')) {
                            const fieldName = $input.attr('name').split('-').pop();
                            const $otherField = $entry.find(`input[name$="other_${fieldName}"]`);
                            value = $otherField.val() || 'Not specified';
                        }
                        if (labelText) {
                        educationHtml += `<li><strong>${labelText}:</strong> ${value}</li>`;
                    }
                    });
                });
                educationHtml += '</ul></div>';
            });
        }

        // Work Experience
        let workHtml = '<h4>Work Experience</h4>';
        const $workEntries = $('#work-formset .work-entry').filter(function() {
            return !$(this).hasClass('d-none') && !$(this).hasClass('deleted') && !$(this).hasClass('template');
        });
        if ($workEntries.length === 0) {
            workHtml += '<p>No work experience provided.</p>';
        } else {
            $workEntries.each(function(index) {
                workHtml += `<div><h5>Work Entry ${index + 1}</h5><ul>`;
                const $entry = $(this);
                $entry.find('.form-group').each(function() {
                    // For each label/input pair in the group
                    const $labels = $(this).find('label');
                    const $inputs = $(this).find('input, select, textarea');
                    $labels.each(function(i, label) {
                        const $label = $(label);
                        const labelText = $label.text().replace('*', '').trim();
                        const $input = $inputs.eq(i);
                        let value = '';
                        if ($input.is(':checkbox')) {
                            value = $input.is(':checked') ? 'Yes' : 'No';
                        } else {
                            value = $input.val() || 'Not provided';
                        }
                        if ($input.val() === 'Other' && $input.is('select')) {
                            const $otherInput = $entry.find('.other-location');
                            value = $otherInput.val() || 'Not specified';
                        }
                        if (labelText) {
                            workHtml += `<li><strong>${labelText}:</strong> ${value}</li>`;
                        }
                    });
                });
                workHtml += '</ul></div>';
            });
        }

        $reviewContent.html(personalInfoHtml + educationHtml + workHtml);
    }

    // --- Form Validation ---
    // Validates each tab before allowing navigation or submission
    function validateTab(tabId) {
        $('#form-errors').hide();
        let isValid = true;
        const $tab = $(`#${tabId}`);
        
        // Clear previous validation states
        $tab.find('.is-invalid').removeClass('is-invalid');
        $tab.find('.invalid-feedback').text('').hide();

        // Personal Info Tab Validation
        if (tabId === 'info') {
            $tab.find('[required]:visible').each(function() {
                if (!$(this).val()) {
                    markInvalid($(this), 'This field is required');
                    isValid = false;
                }
            });
            
            const $skillsField = $('#id_skills');
            if ($skillsField.length && (!$skillsField.val() || $skillsField.val().length === 0)) {
                markInvalid($skillsField, 'Select at least one skill');
                isValid = false;
            }
        }

        // Education Tab Validation
        if (tabId === 'education') {
            const entries = $tab.find('.education-entry').filter(function() {
                return !$(this).hasClass('d-none') && !$(this).hasClass('deleted') && !$(this).hasClass('template');
            });

            if (entries.length === 0) {
                $('#form-errors').text('Please add at least one education entry').show();
                isValid = false;
                return isValid;
            }

            entries.each(function() {
                const $entry = $(this);
                $entry.find('[required]:visible').each(function() {
                    if (!$(this).val()) {
                        $(this).addClass('is-invalid');
                        let $errorElement = $(this).closest('.form-group').find('.invalid-feedback').first();
                        if (!$errorElement.length) {
                            // Dynamically create .invalid-feedback if missing
                            $errorElement = $('<div class="invalid-feedback"></div>').insertAfter($(this));
                        }
                        $errorElement.text('This field is required').show();
                        isValid = false;
                        console.log('Validation error shown for', $(this).attr('name'));
                    }
                });
                $entry.find('select:visible').each(function() {
                    if ($(this).val() === 'Other') {
                        const fieldName = $(this).attr('name');
                        if (fieldName) {
                            const nameParts = fieldName.split('-');
                            const lastPart = nameParts[nameParts.length - 1];
                            const $otherField = $entry.find(`input[name$="other_${lastPart}"]:visible`);
                            if ($otherField.length && !$otherField.val()) {
                                $otherField.addClass('is-invalid');
                                let $errorElement = $otherField.siblings('.invalid-feedback').first();
                                if (!$errorElement.length) {
                                    $errorElement = $entry.find('.invalid-feedback').first();
                                }
                                $errorElement.text('Please specify this value').show();
                                isValid = false;
                            }
                        }
                    }
                });
            });
        }

        // Work Tab Validation
        if (tabId === 'work') {
            const entries = $tab.find('.work-entry').filter(function() {
                return !$(this).hasClass('d-none') && !$(this).hasClass('deleted') && !$(this).hasClass('template');
            });

            if (entries.length === 0) {
                $('#form-errors').text('Please add at least one work experience entry').show();
                isValid = false;
                return isValid;
            }

            entries.each(function() {
                const $entry = $(this);
                // Validate Job Title
                const $jobTitle = $entry.find('input[name$="position"]:visible');
                if ($jobTitle.length && !$jobTitle.val()) {
                    $jobTitle.addClass('is-invalid');
                    let $errorElement = $jobTitle.closest('.form-group').find('.invalid-feedback').first();
                    if (!$errorElement.length) {
                        $errorElement = $('<div class="invalid-feedback"></div>').insertAfter($jobTitle);
                    }
                    $errorElement.text('Job Title is required').show();
                    isValid = false;
                }
                // Validate Company
                const $company = $entry.find('input[name$="company"]:visible');
                if ($company.length && !$company.val()) {
                    $company.addClass('is-invalid');
                    let $errorElement = $company.closest('.form-group').find('.invalid-feedback').first();
                    if (!$errorElement.length) {
                        $errorElement = $('<div class="invalid-feedback"></div>').insertAfter($company);
                    }
                    $errorElement.text('Company is required').show();
                    isValid = false;
                }
                // Validate Start Date
                const $startDate = $entry.find('input[name$="start_date"]:visible');
                if ($startDate.length && !$startDate.val()) {
                    $startDate.addClass('is-invalid');
                    let $errorElement = $startDate.closest('.form-group').find('.invalid-feedback').first();
                    if (!$errorElement.length) {
                        $errorElement = $('<div class="invalid-feedback"></div>').insertAfter($startDate);
                    }
                    $errorElement.text('Start Date is required').show();
                    isValid = false;
                }
                // Existing required validation for all other fields
                $entry.find('[required]:visible').each(function() {
                    if (!$(this).val()) {
                        $(this).addClass('is-invalid');
                        let $errorElement = $(this).closest('.form-group').find('.invalid-feedback').first();
                        if (!$errorElement.length) {
                            $errorElement = $('<div class="invalid-feedback"></div>').insertAfter($(this));
                        }
                        $errorElement.text('This field is required').show();
                        isValid = false;
                    }
                });
                // Special validation for end date
                const $currentlyWorking = $entry.find('input[name$="currently_working"]:visible');
                const $endDate = $entry.find('input[name$="end_date"]:visible');
                if ($currentlyWorking.length && $endDate.length && 
                    !$currentlyWorking.is(':checked') && !$endDate.val()) {
                    $endDate.addClass('is-invalid');
                    let $errorElement = $endDate.siblings('.invalid-feedback').first();
                    if (!$errorElement.length) {
                        $errorElement = $entry.find('.invalid-feedback').first();
                    }
                    $errorElement.text('This field is required unless currently working').show();
                    isValid = false;
                }
            });
        }

        return isValid;
    }

    // Marks a form element as invalid and displays an error message
    function markInvalid($element, message) {
        $element.addClass('is-invalid');
        let $errorElement = $element.closest('.form-group').find('.invalid-feedback').first();
        
        if ($element.attr('id') === 'id_skills') {
            $errorElement = $('#skills-error');
            if (!$errorElement.length) {
                $errorElement = $element.closest('.form-group').find('.invalid-feedback');
            }
        }
        
        if ($errorElement.length) {
            $errorElement.text(message).show();
        }
    }

    // --- Formset Management ---
    // Handles dynamic add/remove for education and work formsets
    function manageFormset(prefix, templateSelector, containerSelector) {
        // Always use the template with __prefix__ in names/ids
        const $template = $(templateSelector);

        $(`#add-${prefix}`).click(function() {
            const $totalFormsInput = $(`#id_${prefix}-TOTAL_FORMS`);
            let totalForms = parseInt($totalFormsInput.val(), 10);

            // Clone the template and update names/ids
            let $newForm = $template.clone();
            $newForm.removeClass('d-none template').removeAttr('id');

            // Replace __prefix__ with the new index everywhere
            $newForm.find('[name], [id], label[for]').each(function() {
                $.each(this.attributes, function() {
                    if (this.specified && this.value.indexOf('__prefix__') !== -1) {
                        this.value = this.value.replace(/__prefix__/g, totalForms);
                    }
                });
            });

            // Clear values and validation states
            $newForm.find('input, select, textarea').not(':checkbox,:radio').val('');
            $newForm.find('input:checkbox, input:radio').prop('checked', false);
            $newForm.find('.invalid-feedback').hide();
            $newForm.find('.is-invalid').removeClass('is-invalid');
            $newForm.find('.other-field').hide().val('');

            // Remove any disabled attribute (in case template disables fields)
            $newForm.find('input, select, textarea').removeAttr('disabled');

            // --- Preserve required attributes from template ---
            $template.find('input, select, textarea').each(function(i, el) {
                if ($(el).attr('required')) {
                    $newForm.find('[name="' + $(el).attr('name').replace('__prefix__', totalForms) + '"]').attr('required', 'required');
                } else {
                    $newForm.find('[name="' + $(el).attr('name').replace('__prefix__', totalForms) + '"]').removeAttr('required');
                }
            });
            // --- End preserve required ---

            // Add the new form to the container
            $(containerSelector).append($newForm);
            $totalFormsInput.val(totalForms + 1);

            // Initialize date pickers for new forms
            $newForm.find('input[name$="start_date"], input[name$="end_date"], input[name$="graduation_year"]').each(function() {
                if (typeof flatpickr !== 'undefined') {
                    const options = {
                        dateFormat: "Y-m-d",
                        allowInput: true
                    };
                    if ($(this).attr('name').includes('graduation_year')) {
                        options.maxDate = 'today';
                    }
                    flatpickr(this, options);
                }
            });
        });

        $(containerSelector).on('click', `.remove-${prefix}`, function() {
            const $entry = $(this).closest(`.${prefix}-entry`);
            $entry.addClass('deleted').hide();
            // Mark for deletion
            const $deleteInput = $entry.find('input[type="checkbox"][name$="-DELETE"]');
            if ($deleteInput.length) {
                $deleteInput.prop('checked', true);
            }
            // Remove required attributes from deleted forms to prevent validation
            $entry.find('input, select, textarea').removeAttr('required');
        });
    }

    // Initialize formset management for education and work
    manageFormset('education', '#education-template', '#education-formset');
    manageFormset('work', '#work-template', '#work-formset');

    // --- Other Field Handling ---
    // Show/hide 'Other' input fields based on select value
    $('#education-formset').on('change', 'select', function() {
        if ($(this).val() === 'Other') {
            const fieldName = $(this).attr('name');
            if (fieldName) {
                const nameParts = fieldName.split('-');
                const lastPart = nameParts[nameParts.length - 1];
                const $otherField = $(this).closest('.education-entry').find(`input[name$="other_${lastPart}"]`);
                if ($otherField.length) {
                    $otherField.show();
                }
            }
        } else {
            const fieldName = $(this).attr('name');
            if (fieldName) {
                const nameParts = fieldName.split('-');
                const lastPart = nameParts[nameParts.length - 1];
                const $otherField = $(this).closest('.education-entry').find(`input[name$="other_${lastPart}"]`);
                if ($otherField.length) {
                    $otherField.hide().val('');
                }
            }
        }
    });

    $('#work-formset').on('change', 'select[name$="-location"]', function() {
        const $otherLocation = $(this).closest('.form-group').find('.other-location');
        if ($(this).val() === 'Other') {
            $otherLocation.show();
        } else {
            $otherLocation.hide().val('');
        }
    });

    // Enable/disable end date based on 'currently working' checkbox
    $('#work-formset').on('change', 'input[name$="-currently_working"]', function() {
        const $endDate = $(this).closest('.work-entry').find('input[name$="-end_date"]');
        const $endDateLabel = $(this).closest('.work-entry').find('label[for$="-end_date"]');
        
        if ($(this).is(':checked')) {
            $endDate.prop('disabled', true).val('').removeAttr('required');
            $endDateLabel.find('.text-danger').remove(); // Remove required asterisk
        } else {
            $endDate.prop('disabled', false).attr('required', 'required');
            if ($endDateLabel.find('.text-danger').length === 0) {
                $endDateLabel.append(' <span class="text-danger">*</span>'); // Add required asterisk
            }
        }
    });

    // --- Form Submission ---
    // Handles AJAX form submission for job application
    $('#application-form').on('submit', function(e) {
        e.preventDefault();
        $('#form-errors').hide();
        
        // Remove required attributes from hidden templates before validation
        removeRequiredFromTemplates();
        
        // Also remove required from deleted entries
        $('.education-entry.deleted, .work-entry.deleted').find('input, select, textarea').removeAttr('required');
        
        const tabs = ['info', 'education', 'work'];
        let isValid = true;
        
        for (const tab of tabs) {
            if (!validateTab(tab)) {
                isValid = false;
                showTab(tab);
                break;
            }
        }
        
        if (!isValid) return;
        
        // --- Combine country code and phone number before submit ---
        var countryCode = $('#country-code-select').val() || '';
        var phoneVal = $('#id_phone').val() || '';
        if (countryCode && phoneVal && phoneVal.indexOf(countryCode) !== 0) {
            $('#id_phone').val(countryCode + phoneVal);
        }
        // --- End combine ---
        const formData = new FormData(this);
        
        $.ajax({
            url: $(this).attr('action') || window.location.href,
            type: 'POST',
            data: formData,
            processData: false,
            contentType: false,
            success: function(response) {
                if (response.success) {
                    // Show success message before redirect
                    $('<div class="alert alert-success text-center" style="position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:9999;">Application form submitted successfully!</div>')
                        .appendTo('body')
                        .delay(1500)
                        .fadeOut(500, function() { $(this).remove(); window.location.href = response.redirect_url; });
                } else {
                    displayFormErrors(response.errors);
                }
            },
            error: function(xhr) {
                try {
                    const response = JSON.parse(xhr.responseText);
                    displayFormErrors(response.errors);
                } catch (e) {
                    $('#form-errors').html('An error occurred. Please try again.').show();
                }
            }
        });
    });

    // Displays form errors returned from the server
    function displayFormErrors(errors) {
        $('#form-errors').html('');
        if (typeof errors === 'string') {
            $('#form-errors').html(errors).show();
        } else if (typeof errors === 'object') {
            for (const field in errors) {
                if (errors.hasOwnProperty(field)) {
                    $('#form-errors').append(`<div>${errors[field]}</div>`);
                }
            }
            $('#form-errors').show();
        }
    }

    // --- Initialize flatpickr for date fields on page load ---
    if (typeof flatpickr !== 'undefined') {
        $('input[name$="start_date"], input[name$="end_date"]').each(function() {
            if (this._flatpickr) { this._flatpickr.destroy(); }
            flatpickr(this, {
                dateFormat: "Y-m-d",
                allowInput: true
            });
        });
        
        $('input[name$="graduation_year"]').each(function() {
            if (this._flatpickr) { this._flatpickr.destroy(); }
            flatpickr(this, {
                dateFormat: "Y-m-d",
                allowInput: true,
                maxDate: 'today'
            });
        });
    }

    // --- Initialize select2 for skills field ---
    if ($.fn.select2) {
        const $skillsField = $('#id_skills');
        if ($skillsField.length) {
            $skillsField.select2({
                placeholder: 'Select your skills',
                width: '100%',
                tags: true,
                tokenSeparators: [',']
            });
        }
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
    // Use event delegation in case the select is dynamically rendered
    $(document).on('change', '#country-code-select', updateFlag);
    updateFlag(); // Set flag on page load
    // --- End country flag update logic ---

    // Ensure phone input has the correct class for alignment
    $('input[name="phone"]').addClass('phone-input-align');
});